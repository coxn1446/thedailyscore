const { isDbHealthy, query } = require('../db');
const productUpdateQueries = require('../queries/productUpdateQueries');
const { notesBody } = require('../utils/releaseNotes');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const BODY_LIMIT = 20000;
const SHA = /^[0-9a-f]{7,64}$/i;
const UPDATE_KEY = /^update:(\d+)$/;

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

const updateDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
};

const updateHeadline = (postedAt) => {
  const date = updateDate(postedAt);
  return date ? `Daily Score Update: ${date}` : 'Daily Score Update';
};

const storyHref = (updateId) => `/news/${encodeURIComponent(`update:${updateId}`)}`;

const presentStory = (row) => ({
  id: `update:${row.update_id}`,
  kind: 'product_update',
  headline: updateHeadline(row.posted_at),
  score_id: null,
  href: storyHref(row.update_id),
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

const storyForKey = async (storyKey) => {
  requireDb();
  const match = UPDATE_KEY.exec(typeof storyKey === 'string' ? storyKey.trim() : '');
  if (!match) return null;
  const found = await query(productUpdateQueries.findById, [Number(match[1])]);
  return found.rows[0] ? presentStory(found.rows[0]) : null;
};

const updateNotes = async (storyKey, body) => {
  requireDb();
  const match = UPDATE_KEY.exec(typeof storyKey === 'string' ? storyKey.trim() : '');
  if (!match) httpError(404, 'Story not found');
  const text = notesBody(body);
  if (!text) httpError(400, 'Release notes are required');
  if (text.length > BODY_LIMIT) httpError(400, 'Release notes are too long');
  const saved = await query(productUpdateQueries.updateBody, [Number(match[1]), text]);
  if (!saved.rows[0]) httpError(404, 'Story not found');
  return presentStory(saved.rows[0]);
};

const fileUpdate = async ({ body, git_from: gitFrom, git_to: gitTo } = {}) => {
  requireDb();
  const text = typeof body === 'string' ? body.trim() : '';
  const to = typeof gitTo === 'string' ? gitTo.trim() : '';
  const from = typeof gitFrom === 'string' && gitFrom.trim() ? gitFrom.trim() : null;
  if (!text) httpError(400, 'Body is required');
  if (text.length > BODY_LIMIT) httpError(400, 'Body is too long');
  if (!SHA.test(to)) httpError(400, 'git_to is invalid');
  if (from && !SHA.test(from)) httpError(400, 'git_from is invalid');
  const saved = await query(productUpdateQueries.insertUpdate, [updateHeadline(new Date()), text, from, to]);
  return presentStory(saved.rows[0]);
};

module.exports = {
  listRecent,
  latestSha,
  storyForKey,
  fileUpdate,
  updateNotes,
  presentStory,
  updateHeadline,
};
