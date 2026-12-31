const crypto = require('crypto');
const { isDbHealthy, query, withTransaction } = require('../db');
const oauthQueries = require('../queries/oauthQueries');
const scoreQueries = require('../queries/scoreQueries');
const { hashToken } = require('../utils/emailTokens');
const oauthService = require('./oauthService');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const NAME_MAX = 80;
const ORIGIN_MAX = 10;
const REDIRECT_MAX = 10;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const envName = () => process.env.NODE_ENV || 'development';
const isLockedEnv = () => envName() === 'production' || envName() === 'qa';

const one = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0] || null;
};

const many = async (text, params) => {
  const result = await query(text, params);
  return result.rows;
};

const originsOf = (row) => {
  if (Array.isArray(row?.allowed_origins) && row.allowed_origins.length) return row.allowed_origins;
  if (row?.allowed_origin) return [row.allowed_origin];
  return [];
};

const presentApp = (row) => {
  const allowedOrigins = originsOf(row);
  return {
    client_id: row.client_id,
    name: row.name,
    game_slug: row.game_slug || null,
    redirect_uris: Array.isArray(row.redirect_uris) ? row.redirect_uris : [],
    allowed_origins: allowedOrigins,
    allowed_origin: allowedOrigins[0] || null,
    requested_game_name: row.requested_game_name || null,
    review_status: row.review_status,
    review_note: row.review_note || null,
    has_client_secret: Boolean(row.client_secret_hash),
    created_at: row.created_at,
    handle: row.handle || undefined,
    display_name: row.display_name || undefined,
  };
};

const trimName = (value, label) => {
  if (typeof value !== 'string' || !value.trim()) httpError(400, `${label} is required`);
  const name = value.trim();
  if (name.length > NAME_MAX) httpError(400, `${label} is too long`);
  return name;
};

const parseOrigin = (value) => {
  if (typeof value !== 'string' || !value.trim()) httpError(400, 'Origin is required');
  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    httpError(400, 'Origin must be a URL, such as https://game.example');
  }
  if (parsed.username || parsed.password) {
    httpError(400, 'Origin cannot include a username or password');
  }
  if (parsed.search || parsed.hash) {
    httpError(400, 'Origin cannot include a query or hash');
  }
  if (parsed.pathname && parsed.pathname !== '/') {
    httpError(400, 'Origin cannot include a path');
  }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol === 'https:') return parsed.origin;
  if (parsed.protocol === 'http:' && local && !isLockedEnv()) return parsed.origin;
  if (parsed.protocol === 'http:') {
    httpError(400, 'Origin must use https, except http://localhost while developing');
  }
  httpError(400, 'Origin must use https');
};

const listedValues = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return [value];
  return [];
};

const parseOrigins = (body = {}) => {
  const listed = listedValues(body.allowed_origins).length
    ? listedValues(body.allowed_origins)
    : listedValues(body.allowed_origin);
  const origins = [...new Set(listed.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean))];
  if (!origins.length) httpError(400, 'Origin is required');
  if (origins.length > ORIGIN_MAX) httpError(400, 'Too many origins');
  return origins.map(parseOrigin);
};

const parseRedirects = (value, origins) => {
  const listed = listedValues(value);
  const uris = [...new Set(listed.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean))];
  if (!uris.length) httpError(400, 'Redirect URI is required');
  if (uris.length > REDIRECT_MAX) httpError(400, 'Too many redirect URIs');
  const allowed = new Set(origins);
  for (const uri of uris) {
    let parsed;
    try {
      parsed = new URL(uri);
    } catch {
      httpError(400, 'Redirect URI must be a URL, such as https://game.example/oauth/callback');
    }
    if (!allowed.has(parsed.origin)) httpError(400, 'Redirect URI must match an origin');
    if (parsed.hash) httpError(400, 'Redirect URI cannot include a hash');
  }
  return uris;
};

const newClientId = () => `ds_${crypto.randomBytes(12).toString('hex')}`;
const newClientSecret = () => `dss_${crypto.randomBytes(24).toString('hex')}`;

const readAppBody = (body = {}) => {
  const name = trimName(body.name, 'App name');
  const requestedGameName = trimName(body.requested_game_name, 'Game name');
  const allowedOrigins = parseOrigins(body);
  const redirectUris = parseRedirects(body.redirect_uris, allowedOrigins);
  return { name, requestedGameName, allowedOrigins, redirectUris };
};

const listApps = async (userId) => {
  requireDb();
  const rows = await many(oauthQueries.listClientsForOwner, [userId]);
  return { apps: rows.map(presentApp) };
};

const getApp = async (userId, clientId) => {
  requireDb();
  const row = await one(oauthQueries.findClient, [clientId]);
  if (!row || Number(row.owner_user_id) !== Number(userId)) httpError(404, 'App not found');
  return { app: presentApp(row) };
};

const createApp = async (userId, body) => {
  requireDb();
  const input = readAppBody(body);
  const clientSecret = newClientSecret();
  let row = null;
  for (let attempt = 0; attempt < 5 && !row; attempt += 1) {
    try {
      row = await one(oauthQueries.insertClient, [
        newClientId(),
        input.name,
        input.redirectUris,
        input.allowedOrigins,
        userId,
        input.requestedGameName,
        hashToken(clientSecret),
      ]);
    } catch (err) {
      if (err.code !== '23505') throw err;
    }
  }
  if (!row) httpError(500, 'Could not create the app');
  oauthService.invalidateOriginCache();
  return { app: presentApp(row), client_secret: clientSecret };
};

const regenerateSecret = async (userId, clientId) => {
  requireDb();
  const existing = await one(oauthQueries.findClient, [clientId]);
  if (!existing || Number(existing.owner_user_id) !== Number(userId)) httpError(404, 'App not found');
  const clientSecret = newClientSecret();
  const row = await one(oauthQueries.updateClientSecretForOwner, [
    clientId,
    userId,
    hashToken(clientSecret),
  ]);
  if (!row) httpError(404, 'App not found');
  return { app: presentApp(row), client_secret: clientSecret };
};

const updateApp = async (userId, clientId, body) => {
  requireDb();
  const existing = await one(oauthQueries.findClient, [clientId]);
  if (!existing || Number(existing.owner_user_id) !== Number(userId)) httpError(404, 'App not found');
  const input = readAppBody({
    name: body.name == null ? existing.name : body.name,
    requested_game_name: body.requested_game_name == null ? existing.requested_game_name : body.requested_game_name,
    allowed_origins: body.allowed_origins == null && body.allowed_origin == null
      ? originsOf(existing)
      : (body.allowed_origins == null ? body.allowed_origin : body.allowed_origins),
    redirect_uris: body.redirect_uris == null ? existing.redirect_uris : body.redirect_uris,
  });
  const row = await one(oauthQueries.updateClientForOwner, [
    clientId,
    userId,
    input.name,
    input.redirectUris,
    input.allowedOrigins,
    input.requestedGameName,
  ]);
  if (!row) httpError(404, 'App not found');
  oauthService.invalidateOriginCache();
  return { app: presentApp(row) };
};

const deleteApp = async (userId, clientId) => {
  requireDb();
  const existing = await one(oauthQueries.findClient, [clientId]);
  if (!existing || Number(existing.owner_user_id) !== Number(userId)) httpError(404, 'App not found');
  await withTransaction(async (client) => {
    await client.query(oauthQueries.deleteCodesForClient, [clientId]);
    await client.query(oauthQueries.deleteTokensForClient, [clientId]);
    await client.query(oauthQueries.deleteGrantsForClient, [clientId]);
    const removed = await client.query(oauthQueries.deleteClientForOwner, [clientId, userId]);
    if (!removed.rows[0]) httpError(404, 'App not found');
  });
  oauthService.invalidateOriginCache();
  return { deleted: true };
};

const listAdminApps = async () => {
  requireDb();
  const [clients, games] = await Promise.all([
    many(oauthQueries.listClientsForAdmin, []),
    many(oauthQueries.listActiveGames, []),
  ]);
  return {
    clients: clients.map(presentApp),
    games,
  };
};

const approveApp = async (clientId, gameSlug) => {
  requireDb();
  const slug = typeof gameSlug === 'string' ? gameSlug.trim() : '';
  if (!slug) httpError(400, 'Game slug is required');
  const game = await one(scoreQueries.findGameBySlug, [slug]);
  if (!game) httpError(400, 'Unknown game');
  const existing = await one(oauthQueries.findClient, [clientId]);
  if (!existing) httpError(404, 'App not found');
  const row = await one(oauthQueries.approveClient, [clientId, slug]);
  oauthService.invalidateOriginCache();
  return { app: presentApp(row) };
};

const rejectApp = async (clientId, reviewNote) => {
  requireDb();
  const note = typeof reviewNote === 'string' ? reviewNote.trim() : '';
  if (!note) httpError(400, 'A message is required');
  if (note.length > 500) httpError(400, 'Message is too long');
  const existing = await one(oauthQueries.findClient, [clientId]);
  if (!existing) httpError(404, 'App not found');
  const row = await one(oauthQueries.rejectClient, [clientId, note]);
  oauthService.invalidateOriginCache();
  return { app: presentApp(row) };
};

module.exports = {
  listApps,
  getApp,
  createApp,
  updateApp,
  regenerateSecret,
  deleteApp,
  listAdminApps,
  approveApp,
  rejectApp,
};
