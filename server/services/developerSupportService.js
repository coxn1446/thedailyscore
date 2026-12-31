const { isDbHealthy, query, withTransaction } = require('../db');
const developerSupportQueries = require('../queries/developerSupportQueries');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const BODY_LIMIT = 500;
const SUBJECT_LIMIT = 80;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const trimBody = (body = {}) => {
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (!text || text.length > BODY_LIMIT) httpError(400, 'A question is required');
  return text;
};

const trimSubject = (body = {}) => {
  const text = typeof body.subject === 'string' ? body.subject.trim() : '';
  if (!text || text.length > SUBJECT_LIMIT) httpError(400, 'A subject is required');
  return text;
};

const presentMessage = (row) => ({
  message_id: Number(row.message_id),
  body: row.body,
  created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
  from_admin: row.from_admin === true || row.from_admin === 't',
  author: {
    user_id: Number(row.author_user_id),
    handle: row.handle || null,
    display_name: row.display_name || null,
    portrait_url: row.portrait_url || null,
  },
});

const presentRequest = (row, messages = []) => ({
  support_request_id: Number(row.support_request_id),
  subject: row.subject,
  body: row.body,
  reply: row.reply || '',
  replied_at: row.replied_at ? new Date(row.replied_at).toISOString() : null,
  created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
  seen: row.seen === true || row.seen === 't',
  hidden: row.hidden === true || row.hidden === 't',
  handle: row.handle || undefined,
  display_name: row.display_name || undefined,
  portrait_url: row.portrait_url || undefined,
  messages,
});

const messagesByRequest = async (requestIds) => {
  if (!requestIds.length) return new Map();
  const { rows } = await query(developerSupportQueries.listMessagesForRequests, [requestIds]);
  const grouped = new Map();
  for (const row of rows) {
    const id = Number(row.support_request_id);
    const list = grouped.get(id) || [];
    list.push(presentMessage(row));
    grouped.set(id, list);
  }
  return grouped;
};

const attachMessages = async (rows) => {
  const requestIds = rows.map((row) => Number(row.support_request_id));
  const grouped = await messagesByRequest(requestIds);
  return rows.map((row) => presentRequest(row, grouped.get(Number(row.support_request_id)) || []));
};

const file = async (userId, body = {}) => {
  requireDb();
  const subject = trimSubject(body);
  const text = trimBody(body);
  const created = await withTransaction(async (client) => {
    const inserted = await client.query(developerSupportQueries.insertRequest, [userId, subject, text]);
    const request = inserted.rows[0];
    await client.query(developerSupportQueries.insertMessage, [request.support_request_id, userId, text, false]);
    return request;
  });
  try {
    await require('./notificationService').notifyStaff({ actorId: userId, kind: 'developer_support' });
  } catch (err) {
    console.error('Admin notice failed:', err.message);
  }
  const [presented] = await attachMessages([{ ...created, user_id: userId }]);
  return { request: presented };
};

const listMine = async (userId) => {
  requireDb();
  const { rows } = await query(developerSupportQueries.listForUser, [userId]);
  return { requests: await attachMessages(rows.map((row) => ({ ...row, user_id: userId }))) };
};

const addMessage = async (userId, supportRequestId, body = {}, { asAdmin = false } = {}) => {
  requireDb();
  const requestId = Number(supportRequestId);
  if (!Number.isInteger(requestId) || requestId <= 0) httpError(400, 'Request not found');
  const text = trimBody(body);
  const found = await query(developerSupportQueries.findRequest, [requestId]);
  const request = found.rows[0];
  if (!request) httpError(404, 'Request not found');
  if (!asAdmin && Number(request.user_id) !== Number(userId)) httpError(404, 'Request not found');
  const saved = await query(developerSupportQueries.insertMessage, [requestId, userId, text, asAdmin === true]);
  if (asAdmin) {
    await query(developerSupportQueries.saveReply, [requestId, text]);
    try {
      await require('./notificationService').notifyReply({
        userId: Number(request.user_id),
        actorId: userId,
        kind: 'developer_support_reply',
        body: text,
      });
    } catch (err) {
      console.error('Reply notice failed:', err.message);
    }
  } else {
    try {
      await require('./notificationService').notifyStaff({ actorId: userId, kind: 'developer_support' });
    } catch (err) {
      console.error('Admin notice failed:', err.message);
    }
  }
  const author = await query(developerSupportQueries.findAuthor, [userId]);
  return {
    message: presentMessage({
      ...saved.rows[0],
      ...(author.rows[0] || {}),
    }),
  };
};

module.exports = { file, listMine, addMessage, BODY_LIMIT, SUBJECT_LIMIT, attachMessages, presentRequest };
