const { isDbHealthy, query } = require('../db');
const gameRequestQueries = require('../queries/gameRequestQueries');
const bugQueries = require('../queries/bugQueries');
const featureRequestQueries = require('../queries/featureRequestQueries');
const developerSupportQueries = require('../queries/developerSupportQueries');
const feedQueries = require('../queries/feedQueries');
const { reasonLabel } = require('../constants/commentReportReasons');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const flagged = (value) => value === true || value === 't';

const listRequests = async ({ hidden = false } = {}) => {
  requireDb();
  const listed = await query(gameRequestQueries.listRequests, [hidden === true]);
  return {
    requests: listed.rows.map((row) => ({
      request_id: Number(row.request_id),
      game_name: row.game_name,
      note: row.note || '',
      reply: row.reply || '',
      replied_at: row.replied_at ? new Date(row.replied_at).toISOString() : null,
      seen: flagged(row.seen),
      hidden: flagged(row.hidden),
      created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
      handle: row.handle,
      display_name: row.display_name,
    })),
  };
};

const listFeatures = async ({ hidden = false } = {}) => {
  requireDb();
  const listed = await query(featureRequestQueries.listRequests, [hidden === true]);
  return {
    features: listed.rows.map((row) => ({
      feature_request_id: Number(row.feature_request_id),
      body: row.body,
      reply: row.reply || '',
      replied_at: row.replied_at ? new Date(row.replied_at).toISOString() : null,
      seen: flagged(row.seen),
      hidden: flagged(row.hidden),
      created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
      handle: row.handle,
      display_name: row.display_name,
    })),
  };
};

const listSupport = async ({ hidden = false } = {}) => {
  requireDb();
  const listed = await query(developerSupportQueries.listRequests, [hidden === true]);
  const requests = await require('./developerSupportService').attachMessages(listed.rows);
  return {
    requests: requests.map((row) => ({
      ...row,
      seen: flagged(row.seen),
      hidden: flagged(row.hidden),
    })),
  };
};

const listCommentReports = async ({ hidden = false } = {}) => {
  requireDb();
  const listed = await query(feedQueries.listCommentReports, [hidden === true]);
  return {
    reports: listed.rows.map((row) => ({
      report_id: Number(row.report_id),
      reason: reasonLabel(row.reason_code),
      details: row.details || '',
      comment_body: row.comment_body || '',
      author_name: row.author_name || row.author_handle || '',
      seen: flagged(row.seen),
      hidden: flagged(row.hidden),
      created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
      handle: row.handle,
      display_name: row.display_name,
    })),
  };
};

const setHidden = async (kind, id, hidden) => {
  requireDb();
  const requestId = Number(id);
  if (!Number.isInteger(requestId) || requestId <= 0) httpError(400, 'Request not found');
  const sql = kind === 'feature'
    ? featureRequestQueries.setHidden
    : kind === 'bug'
      ? bugQueries.setHidden
      : kind === 'comment'
        ? feedQueries.setCommentReportHidden
        : kind === 'support'
          ? developerSupportQueries.setHidden
          : gameRequestQueries.setHidden;
  const { rows } = await query(sql, [requestId, hidden === true]);
  if (!rows[0]) httpError(404, 'Request not found');
  return { hidden: flagged(rows[0].hidden) };
};

const unseenCount = async () => {
  requireDb();
  const [requests, bugs, features, flags, support] = await Promise.all([
    query(gameRequestQueries.countUnseen),
    query(bugQueries.countUnseen),
    query(featureRequestQueries.countUnseen),
    query(feedQueries.countUnseenCommentReports),
    query(developerSupportQueries.countUnseen),
  ]);
  const count = [requests, bugs, features, flags, support].reduce(
    (sum, result) => sum + (Number(result?.rows?.[0]?.count) || 0),
    0
  );
  return { count };
};

const REPLY_LIMIT = 500;

const replyTo = async (kind, id, adminId, body = {}) => {
  requireDb();
  const requestId = Number(id);
  if (!Number.isInteger(requestId) || requestId <= 0) httpError(400, 'Request not found');
  const note = typeof body.body === 'string' ? body.body.trim() : '';
  if (!note) httpError(400, 'A reply is required');
  if (note.length > REPLY_LIMIT) httpError(400, 'Reply is too long');
  const lookup = kind === 'feature'
    ? featureRequestQueries.findRequest
    : kind === 'bug'
      ? bugQueries.findReport
      : kind === 'support'
        ? developerSupportQueries.findRequest
        : gameRequestQueries.findRequest;
  const save = kind === 'feature'
    ? featureRequestQueries.saveReply
    : kind === 'bug'
      ? bugQueries.saveReply
      : kind === 'support'
        ? developerSupportQueries.saveReply
        : gameRequestQueries.saveReply;
  const found = await query(lookup, [requestId]);
  if (!found.rows[0]) httpError(404, 'Request not found');
  const saved = await query(save, [requestId, note]);
  const filerId = Number(found.rows[0].user_id);
  const replyKind = kind === 'feature'
    ? 'feature_request_reply'
    : kind === 'bug'
      ? 'bug_report_reply'
      : kind === 'support'
        ? 'developer_support_reply'
        : 'game_request_reply';
  try {
    await require('./notificationService').notifyReply({
      userId: filerId,
      actorId: adminId,
      kind: replyKind,
      body: note,
    });
  } catch (err) {
    console.error('Reply notice failed:', err.message);
  }
  return {
    reply: saved.rows[0].reply,
    replied_at: saved.rows[0].replied_at ? new Date(saved.rows[0].replied_at).toISOString() : null,
  };
};

const markSeen = async () => {
  requireDb();
  await query(gameRequestQueries.markSeen);
  await query(bugQueries.markSeen);
  await query(featureRequestQueries.markSeen);
  await query(developerSupportQueries.markSeen);
  await query(feedQueries.markCommentReportsSeen);
  return { count: 0 };
};

module.exports = { listRequests, listFeatures, listSupport, listCommentReports, unseenCount, markSeen, setHidden, replyTo };
