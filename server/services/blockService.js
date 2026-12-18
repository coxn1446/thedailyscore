const { isDbHealthy, query } = require('../db');
const blockQueries = require('../queries/blockQueries');
const userQueries = require('../queries/userQueries');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const one = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0] || null;
};

const present = (row) => ({
  user_id: Number(row.user_id),
  handle: row.handle,
  display_name: row.display_name,
  portrait_url: row.portrait_url || null,
});

const requireOther = async (userId, blockedId) => {
  const id = Number(blockedId);
  if (!Number.isInteger(id) || id <= 0) httpError(404, 'Unknown account');
  if (Number(userId) === id) httpError(400, 'You cannot block yourself');
  const user = await one(userQueries.findById, [id]);
  if (!user || user.suspended) httpError(404, 'Unknown account');
  return user;
};

const list = async (userId) => {
  requireDb();
  const listed = await query(blockQueries.listBlocks, [userId]);
  return { users: listed.rows.map(present) };
};

const block = async (userId, blockedId) => {
  requireDb();
  const user = await requireOther(userId, blockedId);
  await query(blockQueries.insertBlock, [userId, user.user_id]);
  return { blocked: true, user: present(user) };
};

const unblock = async (userId, blockedId) => {
  requireDb();
  const user = await requireOther(userId, blockedId);
  await query(blockQueries.deleteBlock, [userId, user.user_id]);
  return { blocked: false, user: present(user) };
};

module.exports = {
  list,
  block,
  unblock,
};
