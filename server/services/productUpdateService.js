const { isDbHealthy, query } = require('../db');
const productUpdateQueries = require('../queries/productUpdateQueries');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const HEADLINE_LIMIT = 280;
const BODY_LIMIT = 4000;
const SHA = /^[0-9a-f]{7,64}$/i;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const loggedAt = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
};

const presentStory = (row) => ({
  id: `update:${row.update_id}`,
  kind: 'product_update',
  headline: row.headline,
  score_id: null,
  href: '/',
  created_at: loggedAt(row.posted_at),
  user: null,
  game: null,
  body: row.body || '',
});

const listRecent = async () => {
  requireDb();
  const listed = await query(productUpdateQueries.listRecent);
  return listed.rows.map(presentStory);
};

const latestSha = async () => {
  requireDb();
  const found = await query(productUpdateQueries.latestSha);
  return found.rows[0]?.git_to || null;
};

const fileUpdate = async ({ headline, body, git_from: gitFrom, git_to: gitTo } = {}) => {
  requireDb();
  const title = typeof headline === 'string' ? headline.trim() : '';
  const text = typeof body === 'string' ? body.trim() : '';
  const to = typeof gitTo === 'string' ? gitTo.trim() : '';
  const from = typeof gitFrom === 'string' && gitFrom.trim() ? gitFrom.trim() : null;
  if (!title) httpError(400, 'Headline is required');
  if (title.length > HEADLINE_LIMIT) httpError(400, 'Headline is too long');
  if (!text) httpError(400, 'Body is required');
  if (text.length > BODY_LIMIT) httpError(400, 'Body is too long');
  if (!SHA.test(to)) httpError(400, 'git_to is invalid');
  if (from && !SHA.test(from)) httpError(400, 'git_from is invalid');
  const saved = await query(productUpdateQueries.insertUpdate, [title, text, from, to]);
  return presentStory(saved.rows[0]);
};

module.exports = {
  listRecent,
  latestSha,
  fileUpdate,
  presentStory,
};
