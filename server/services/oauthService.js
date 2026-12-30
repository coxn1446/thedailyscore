const crypto = require('crypto');
const { isDbHealthy, query, withTransaction } = require('../db');
const oauthQueries = require('../queries/oauthQueries');
const userQueries = require('../queries/userQueries');
const { createToken, hashToken } = require('../utils/emailTokens');
const { presentUser, needsPolicyAcceptance } = require('../utils/policyVersions');
const { parsePaste } = require('../parsers');
const scoreService = require('./scoreService');
const { recordPartnerScorePosted } = require('../helpers/analyticsCollect');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const REQUIRED_SCOPES = ['profile:read', 'scores:write'];
const REQUIRED_SCOPE = REQUIRED_SCOPES.join(' ');
const CODE_TTL_MS = 60 * 1000;
const ACCESS_TTL_MS = 60 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const STATE_MIN = 8;
const STATE_MAX = 256;
const VERIFIER_PATTERN = /^[A-Za-z0-9\-._~]{43,128}$/;
const CHALLENGE_PATTERN = /^[A-Za-z0-9\-._~]{43,128}$/;

const httpError = (status, message, extra = {}) => {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const one = async (client, text, params) => {
  const result = client ? await client.query(text, params) : await query(text, params);
  return result.rows[0] || null;
};

const many = async (client, text, params) => {
  const result = client ? await client.query(text, params) : await query(text, params);
  return result.rows;
};

const envName = () => process.env.NODE_ENV || 'development';
const isLockedEnv = () => envName() === 'production' || envName() === 'qa';

const s256 = (verifier) => crypto.createHash('sha256').update(verifier).digest('base64url');

const secretMatches = (presented, hash) => {
  if (typeof presented !== 'string' || !presented.trim() || typeof hash !== 'string' || !hash) return false;
  const left = Buffer.from(hashToken(presented), 'hex');
  const right = Buffer.from(hash, 'hex');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
};

const requireClientSecret = (client, body = {}) => {
  if (!client?.client_secret_hash) return;
  if (!secretMatches(body.client_secret, client.client_secret_hash)) httpError(400, 'invalid_client');
};

const normalizeScope = (value) => {
  if (typeof value !== 'string') return null;
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  const unique = [...new Set(parts)].sort();
  if (unique.length !== REQUIRED_SCOPES.length) return null;
  if (unique[0] !== 'profile:read' || unique[1] !== 'scores:write') return null;
  return REQUIRED_SCOPE;
};

const redirectAllowed = (client, redirectUri) => {
  if (typeof redirectUri !== 'string' || !redirectUri.trim()) return false;
  const uri = redirectUri.trim();
  const listed = Array.isArray(client.redirect_uris) ? client.redirect_uris : [];
  if (listed.includes(uri)) return true;
  if (isLockedEnv()) return false;
  try {
    const parsed = new URL(uri);
    if (parsed.protocol !== 'http:') return false;
    if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') return false;
    return parsed.pathname === '/oauth/callback' && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
};

const appendQuery = (redirectUri, params) => {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(params)) {
    if (value != null) url.searchParams.set(key, String(value));
  }
  return url.toString();
};

const readAuthorize = (input = {}) => ({
  response_type: typeof input.response_type === 'string' ? input.response_type.trim() : '',
  client_id: typeof input.client_id === 'string' ? input.client_id.trim() : '',
  redirect_uri: typeof input.redirect_uri === 'string' ? input.redirect_uri.trim() : '',
  scope: typeof input.scope === 'string' ? input.scope.trim() : '',
  state: typeof input.state === 'string' ? input.state.trim() : '',
  code_challenge: typeof input.code_challenge === 'string' ? input.code_challenge.trim() : '',
  code_challenge_method: typeof input.code_challenge_method === 'string' ? input.code_challenge_method.trim() : '',
});

const loadClient = async (clientId) => {
  requireDb();
  if (!clientId) return null;
  return one(null, oauthQueries.findClient, [clientId]);
};

const reviewAllows = (client, user) => {
  if (!client || client.review_status === 'approved' || !client.review_status) return true;
  if (client.review_status === 'rejected') return false;
  if (!user) return true;
  return client.owner_user_id != null && Number(client.owner_user_id) === Number(user.user_id);
};

const reviewBlockMessage = (client) => (
  client?.review_status === 'rejected'
    ? 'This game is not approved.'
    : 'This game is still in review.'
);

const validateAuthorize = async (input) => {
  const req = readAuthorize(input);
  const client = await loadClient(req.client_id);
  if (!client) {
    return { ok: false, stay: true, error: 'unauthorized_client', message: 'This game is not set up with The Daily Score.' };
  }
  if (!redirectAllowed(client, req.redirect_uri)) {
    return { ok: false, stay: true, error: 'invalid_request', message: 'Redirect URI is not allowed' };
  }
  if (!req.state || req.state.length < STATE_MIN || req.state.length > STATE_MAX) {
    return {
      ok: false,
      stay: false,
      error: 'invalid_request',
      message: 'State is required',
      redirect: appendQuery(req.redirect_uri, { error: 'invalid_request', state: req.state || undefined }),
    };
  }
  if (req.response_type !== 'code') {
    return {
      ok: false,
      stay: false,
      error: 'unsupported_response_type',
      message: 'Response type must be code',
      redirect: appendQuery(req.redirect_uri, { error: 'unsupported_response_type', state: req.state }),
    };
  }
  if (!normalizeScope(req.scope)) {
    return {
      ok: false,
      stay: false,
      error: 'invalid_scope',
      message: 'Scope is not allowed',
      redirect: appendQuery(req.redirect_uri, { error: 'invalid_scope', state: req.state }),
    };
  }
  if (!req.code_challenge || req.code_challenge_method !== 'S256' || !CHALLENGE_PATTERN.test(req.code_challenge)) {
    return {
      ok: false,
      stay: false,
      error: 'invalid_request',
      message: 'PKCE S256 is required',
      redirect: appendQuery(req.redirect_uri, { error: 'invalid_request', state: req.state }),
    };
  }
  return { ok: true, client, request: { ...req, scope: REQUIRED_SCOPE } };
};

const publicProfile = (user) => ({
  handle: user.handle,
  display_name: user.display_name || null,
  portrait_url: typeof user.portrait_url === 'string' && user.portrait_url.trim() ? user.portrait_url : null,
});

const consentBinding = (request) => hashToken([
  request.client_id,
  request.redirect_uri,
  request.scope,
  request.state,
  request.code_challenge,
].join('\n'));

const issueCsrf = (session, request) => {
  const csrf = createToken();
  session.oauthConsent = {
    csrf,
    binding: consentBinding(request),
    expires_at: Date.now() + 10 * 60 * 1000,
  };
  return csrf;
};

const readCsrf = (session, request, csrf) => {
  const stored = session?.oauthConsent;
  if (!stored || typeof csrf !== 'string' || !csrf.trim()) return false;
  if (stored.expires_at < Date.now()) return false;
  if (stored.csrf !== csrf.trim()) return false;
  return stored.binding === consentBinding(request);
};

const authorizeView = async (input, user, session) => {
  const checked = await validateAuthorize(input);
  if (!checked.ok) return checked;
  if (!reviewAllows(checked.client, user)) {
    return {
      ok: false,
      stay: true,
      error: 'unauthorized_client',
      message: reviewBlockMessage(checked.client),
    };
  }
  const presented = user ? presentUser(user) : null;
  if (presented?.suspended) {
    return {
      ok: true,
      status: 'suspended',
      client: { client_id: checked.client.client_id, name: checked.client.name },
      request: checked.request,
    };
  }
  if (!presented) {
    return {
      ok: true,
      status: 'signed_out',
      client: { client_id: checked.client.client_id, name: checked.client.name },
      request: checked.request,
    };
  }
  if (presented.needs_handle || !presented.handle) {
    return {
      ok: true,
      status: 'needs_handle',
      client: { client_id: checked.client.client_id, name: checked.client.name },
      request: checked.request,
    };
  }
  if (needsPolicyAcceptance(presented)) {
    return {
      ok: true,
      status: 'needs_policy',
      client: { client_id: checked.client.client_id, name: checked.client.name },
      request: checked.request,
      user: publicProfile(presented),
    };
  }
  return {
    ok: true,
    status: 'consent',
    client: { client_id: checked.client.client_id, name: checked.client.name },
    request: checked.request,
    user: publicProfile(presented),
    csrf: issueCsrf(session, checked.request),
    facts: [
      `${checked.client.name} wants to see your Daily Score handle, display name, and portrait`,
      `${checked.client.name} wants to post your ${checked.client.name} result to The Daily Score`,
      `${checked.client.name} will not receive your email, friends, or other games`,
      'You can disconnect in Settings',
    ],
  };
};

const ensureGrant = async (client, userId, clientId, scope) => {
  const existing = await one(client, oauthQueries.findActiveGrant, [userId, clientId]);
  if (existing) return existing;
  return one(client, oauthQueries.insertGrant, [userId, clientId, scope]);
};

const decideConsent = async ({ user, session, body }) => {
  if (!user) httpError(401, 'Not authenticated');
  const presented = presentUser(user);
  if (presented.suspended) httpError(403, 'Account is suspended');
  if (presented.needs_handle || !presented.handle) httpError(403, 'Handle required');
  if (needsPolicyAcceptance(presented)) httpError(403, 'Policy acceptance required');
  const checked = await validateAuthorize(body);
  if (!checked.ok) {
    if (checked.stay) httpError(400, checked.message, { oauth: checked });
    return { redirect: checked.redirect };
  }
  if (!reviewAllows(checked.client, presented)) {
    httpError(403, reviewBlockMessage(checked.client));
  }
  if (!readCsrf(session, checked.request, body?.csrf)) httpError(403, 'Consent check failed');
  delete session.oauthConsent;
  const decision = body?.decision === 'deny' ? 'deny' : 'allow';
  if (decision === 'deny') {
    return {
      redirect: appendQuery(checked.request.redirect_uri, {
        error: 'access_denied',
        state: checked.request.state,
      }),
    };
  }
  const code = createToken();
  const codeHash = hashToken(code);
  await withTransaction(async (tx) => {
    const grant = await ensureGrant(tx, presented.user_id, checked.client.client_id, checked.request.scope);
    await one(tx, oauthQueries.insertCode, [
      codeHash,
      checked.client.client_id,
      presented.user_id,
      grant.grant_id,
      checked.request.redirect_uri,
      checked.request.scope,
      checked.request.code_challenge,
      new Date(Date.now() + CODE_TTL_MS),
    ]);
  });
  return {
    redirect: appendQuery(checked.request.redirect_uri, {
      code,
      state: checked.request.state,
    }),
  };
};

const issueTokens = async (client, grantId, scope) => {
  const access = createToken();
  const refresh = createToken();
  await one(client, oauthQueries.insertToken, [hashToken(access), grantId, 'access', new Date(Date.now() + ACCESS_TTL_MS)]);
  await one(client, oauthQueries.insertToken, [hashToken(refresh), grantId, 'refresh', new Date(Date.now() + REFRESH_TTL_MS)]);
  return {
    token_type: 'Bearer',
    expires_in: 3600,
    access_token: access,
    refresh_token: refresh,
    scope,
  };
};

const revokeGrantFamily = async (client, grantId) => {
  await one(client, oauthQueries.revokeGrant, [grantId]);
  if (client) await client.query(oauthQueries.revokeGrantTokens, [grantId]);
  else await query(oauthQueries.revokeGrantTokens, [grantId]);
};

const exchangeCode = async (body = {}) => {
  requireDb();
  const grantType = typeof body.grant_type === 'string' ? body.grant_type.trim() : '';
  const clientId = typeof body.client_id === 'string' ? body.client_id.trim() : '';
  const client = await loadClient(clientId);
  if (!client) httpError(400, 'invalid_client');
  requireClientSecret(client, body);
  if (grantType === 'authorization_code') {
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const redirectUri = typeof body.redirect_uri === 'string' ? body.redirect_uri.trim() : '';
    const verifier = typeof body.code_verifier === 'string' ? body.code_verifier.trim() : '';
    if (!code || !redirectUri || !verifier) httpError(400, 'invalid_request');
    if (!VERIFIER_PATTERN.test(verifier)) httpError(400, 'invalid_grant');
    if (!redirectAllowed(client, redirectUri)) httpError(400, 'invalid_grant');
    const row = await one(null, oauthQueries.findCode, [hashToken(code)]);
    if (!row || row.client_id !== client.client_id || row.redirect_uri !== redirectUri) {
      httpError(400, 'invalid_grant');
    }
    if (row.consumed_at || new Date(row.expires_at).getTime() <= Date.now()) httpError(400, 'invalid_grant');
    if (s256(verifier) !== row.code_challenge) httpError(400, 'invalid_grant');
    const consumed = await one(null, oauthQueries.consumeCode, [row.code_hash]);
    if (!consumed) httpError(400, 'invalid_grant');
    const user = presentUser(await one(null, userQueries.findById, [row.user_id]));
    if (!user) httpError(400, 'invalid_grant');
    if (user.suspended) httpError(403, 'Account is suspended');
    return withTransaction((tx) => issueTokens(tx, row.grant_id, row.scope));
  }
  if (grantType === 'refresh_token') {
    const refresh = typeof body.refresh_token === 'string' ? body.refresh_token.trim() : '';
    if (!refresh) httpError(400, 'invalid_request');
    const row = await one(null, oauthQueries.findToken, [hashToken(refresh)]);
    if (!row || row.kind !== 'refresh' || row.client_id !== client.client_id) httpError(400, 'invalid_grant');
    if (row.revoked_at || row.grant_revoked_at) {
      await withTransaction((tx) => revokeGrantFamily(tx, row.grant_id));
      httpError(400, 'invalid_grant');
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) httpError(400, 'invalid_grant');
    if (row.suspended) {
      await revokeUser(row.user_id);
      httpError(403, 'Account is suspended');
    }
    return withTransaction(async (tx) => {
      await one(tx, oauthQueries.revokeToken, [row.token_hash]);
      await tx.query(oauthQueries.revokeGrantTokens, [row.grant_id]);
      return issueTokens(tx, row.grant_id, row.scope);
    });
  }
  httpError(400, 'unsupported_grant_type');
};

const revokePresentedToken = async (body = {}) => {
  requireDb();
  const clientId = typeof body.client_id === 'string' ? body.client_id.trim() : '';
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const client = await loadClient(clientId);
  if (!client || !token) return { ok: true };
  if (client.client_secret_hash) requireClientSecret(client, body);
  const row = await one(null, oauthQueries.findToken, [hashToken(token)]);
  if (!row || row.client_id !== client.client_id) return { ok: true };
  await withTransaction((tx) => revokeGrantFamily(tx, row.grant_id));
  return { ok: true };
};

const loadPartnerToken = async (raw, kind = 'access') => {
  requireDb();
  if (typeof raw !== 'string' || !raw.trim()) httpError(401, 'Not authenticated');
  const row = await one(null, oauthQueries.findToken, [hashToken(raw.trim())]);
  if (!row || row.kind !== kind) httpError(401, 'Not authenticated');
  if (row.revoked_at || row.grant_revoked_at) httpError(401, 'Not authenticated');
  if (new Date(row.expires_at).getTime() <= Date.now()) httpError(401, 'Not authenticated');
  if (row.suspended) {
    await revokeUser(row.user_id);
    httpError(403, 'Account is suspended');
  }
  return row;
};

const requireScope = (row, scope) => {
  const scopes = String(row.scope || '').split(/\s+/);
  if (!scopes.includes(scope)) httpError(403, 'Insufficient scope');
};

const partnerProfile = async (tokenRow) => {
  requireScope(tokenRow, 'profile:read');
  return publicProfile(tokenRow);
};

const partnerSource = (origin, clientId) => {
  if (typeof origin === 'string' && origin.trim()) {
    try {
      const host = new URL(origin.trim()).host.toLowerCase();
      if (/^[a-z0-9._:-]{1,253}$/.test(host)) return host;
    } catch {
      /* fall through to the client id */
    }
  }
  const id = typeof clientId === 'string' ? clientId.trim().toLowerCase() : '';
  return /^[a-z0-9._:-]{1,253}$/.test(id) ? id : 'partner';
};

const partnerPost = async (tokenRow, paste, origin) => {
  requireScope(tokenRow, 'scores:write');
  if (!tokenRow.game_slug) httpError(400, 'Unrecognized result');
  const parsed = parsePaste(typeof paste === 'string' ? paste : '');
  if (!parsed || parsed.slug !== tokenRow.game_slug) httpError(400, 'Unrecognized result');
  const source = partnerSource(origin, tokenRow.client_id);
  const posted = await scoreService.confirm(
    tokenRow.user_id,
    paste,
    new Date(),
    [],
    tokenRow.timezone || 'UTC',
    undefined,
    { source }
  );
  if (posted?.score_id && !posted.updated) {
    recordPartnerScorePosted({
      userId: tokenRow.user_id,
      scoreId: posted.score_id,
      gameSlug: tokenRow.game_slug,
      source,
    }).catch(() => {});
  }
  return posted;
};

const listGrants = async (userId) => {
  requireDb();
  const rows = await many(null, oauthQueries.listGrantsForUser, [userId]);
  return {
    grants: rows.map((row) => ({
      client_id: row.client_id,
      name: row.name,
      game_slug: row.game_slug,
      scope: row.scope,
      created_at: row.created_at,
    })),
  };
};

const disconnect = async (userId, clientId) => {
  requireDb();
  const grant = await one(null, oauthQueries.findActiveGrant, [userId, clientId]);
  if (!grant) httpError(404, 'Grant not found');
  await withTransaction(async (tx) => {
    await revokeGrantFamily(tx, grant.grant_id);
  });
  return { ok: true };
};

const revokeUser = async (userId) => {
  if (!isDbHealthy() || userId == null) return;
  await query(oauthQueries.revokeUserTokens, [userId]);
  await query(oauthQueries.revokeUserGrants, [userId]);
};

let originCache = { at: 0, origins: new Set(['https://factoroid.io']) };

const invalidateOriginCache = () => {
  originCache = { at: 0, origins: new Set(['https://factoroid.io']) };
};

const allowedOrigins = async () => {
  if (Date.now() - originCache.at < 30 * 1000 && originCache.origins.size) return originCache.origins;
  const origins = new Set(['https://factoroid.io']);
  if (isDbHealthy()) {
    try {
      const rows = await many(null, oauthQueries.listOrigins, []);
      for (const row of rows) {
        const listed = Array.isArray(row.allowed_origins)
          ? row.allowed_origins
          : (row.allowed_origin ? [row.allowed_origin] : []);
        for (const origin of listed) {
          if (origin) origins.add(origin);
        }
      }
    } catch {
      /* keep the seeded origin */
    }
  }
  originCache = { at: Date.now(), origins };
  return origins;
};

const isAllowedPartnerOrigin = async (origin) => {
  if (!origin) return true;
  const origins = await allowedOrigins();
  if (origins.has(origin)) return true;
  if (isLockedEnv()) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch {
    return false;
  }
};

module.exports = {
  REQUIRED_SCOPE,
  validateAuthorize,
  authorizeView,
  decideConsent,
  exchangeCode,
  revokePresentedToken,
  loadPartnerToken,
  partnerProfile,
  partnerPost,
  listGrants,
  disconnect,
  revokeUser,
  isAllowedPartnerOrigin,
  invalidateOriginCache,
  s256,
  normalizeScope,
};
