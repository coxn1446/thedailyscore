const { isDbHealthy, query } = require('../db');
const featureRequestQueries = require('../queries/featureRequestQueries');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const BODY_LIMIT = 500;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const file = async (userId, body = {}) => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
  const text = typeof body.feature === 'string' ? body.feature.trim() : '';
  if (!text || text.length > BODY_LIMIT) httpError(400, 'A feature is required');
  const { rows } = await query(featureRequestQueries.insertRequest, [userId, text]);
  return {
    request: {
      feature_request_id: Number(rows[0].feature_request_id),
      body: rows[0].body,
      created_at: rows[0].created_at,
    },
  };
};

module.exports = { file, BODY_LIMIT };
