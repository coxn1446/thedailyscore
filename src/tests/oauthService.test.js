jest.mock('../../server/services/scoreService', () => ({
  confirm: jest.fn(),
}));

jest.mock('../../server/db', () => {
  const query = jest.fn();
  return {
    isDbHealthy: jest.fn(() => true),
    query,
    withTransaction: jest.fn(async (fn) => fn({ query })),
  };
});

const crypto = require('crypto');
const { query } = require('../../server/db');
const oauthQueries = require('../../server/queries/oauthQueries');
const userQueries = require('../../server/queries/userQueries');
const scoreService = require('../../server/services/scoreService');
const oauthService = require('../../server/services/oauthService');
const { hashToken } = require('../../server/utils/emailTokens');

const client = {
  client_id: 'factoroid',
  name: 'Factoroid',
  game_slug: 'factoroid',
  redirect_uris: ['https://factoroid.io/oauth/callback'],
  allowed_origins: ['https://factoroid.io'],
  owner_user_id: 4,
  review_status: 'approved',
};

const reader = {
  user_id: 4,
  email: 'ada@example.com',
  handle: 'ada',
  display_name: 'Ada',
  portrait_url: '/uploads/ada.png',
  timezone: 'UTC',
  suspended: false,
  tos_accepted_version: '2026-12-27',
  privacy_accepted_version: '2026-12-31',
  password: 'hash',
};

const verifier = 'a'.repeat(43);
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

const authorizeInput = {
  response_type: 'code',
  client_id: 'factoroid',
  redirect_uri: 'https://factoroid.io/oauth/callback',
  scope: 'profile:read scores:write',
  state: 'state-123',
  code_challenge: challenge,
  code_challenge_method: 'S256',
};

let grants;
let codes;
let tokens;
let nextGrant;

const installQuery = () => {
  query.mockImplementation(async (sql, params) => {
    if (sql === oauthQueries.findClient) {
      if (params[0] === 'factoroid') return { rows: [client] };
      if (params[0] === 'pending-game') {
        return {
          rows: [{
            ...client,
            client_id: 'pending-game',
            name: 'Pending Game',
            game_slug: null,
            review_status: 'pending',
            owner_user_id: 4,
          }],
        };
      }
      if (params[0] === 'rejected-game') {
        return {
          rows: [{
            ...client,
            client_id: 'rejected-game',
            name: 'Rejected Game',
            game_slug: null,
            review_status: 'rejected',
            owner_user_id: 4,
          }],
        };
      }
      if (params[0] === 'secret-game') {
        return {
          rows: [{
            ...client,
            client_id: 'secret-game',
            name: 'Secret Game',
            client_secret_hash: hashToken('dss_live'),
          }],
        };
      }
      return { rows: [] };
    }
    if (sql === oauthQueries.listOrigins) {
      return { rows: [{ allowed_origins: client.allowed_origins }] };
    }
    if (sql === userQueries.findById) {
      return { rows: params[0] === 4 ? [reader] : [] };
    }
    if (sql === oauthQueries.findActiveGrant) {
      const row = grants.find((grant) => (
        grant.user_id === params[0] && grant.client_id === params[1] && !grant.revoked_at
      ));
      return { rows: row ? [row] : [] };
    }
    if (sql === oauthQueries.insertGrant) {
      const row = {
        grant_id: nextGrant,
        user_id: params[0],
        client_id: params[1],
        scope: params[2],
        created_at: new Date(),
        revoked_at: null,
      };
      nextGrant += 1;
      grants.push(row);
      return { rows: [row] };
    }
    if (sql === oauthQueries.insertCode) {
      const row = {
        code_hash: params[0],
        client_id: params[1],
        user_id: params[2],
        grant_id: params[3],
        redirect_uri: params[4],
        scope: params[5],
        code_challenge: params[6],
        expires_at: params[7],
        consumed_at: null,
      };
      codes.push(row);
      return { rows: [row] };
    }
    if (sql === oauthQueries.findCode) {
      const row = codes.find((code) => code.code_hash === params[0]);
      return { rows: row ? [row] : [] };
    }
    if (sql === oauthQueries.consumeCode) {
      const row = codes.find((code) => code.code_hash === params[0] && !code.consumed_at);
      if (!row || new Date(row.expires_at).getTime() <= Date.now()) return { rows: [] };
      row.consumed_at = new Date();
      return { rows: [row] };
    }
    if (sql === oauthQueries.insertToken) {
      const row = {
        token_hash: params[0],
        grant_id: params[1],
        kind: params[2],
        expires_at: params[3],
        revoked_at: null,
      };
      tokens.push(row);
      return { rows: [row] };
    }
    if (sql === oauthQueries.findToken) {
      const token = tokens.find((row) => row.token_hash === params[0]);
      if (!token) return { rows: [] };
      const grant = grants.find((row) => row.grant_id === token.grant_id);
      return {
        rows: [{
          ...token,
          user_id: grant.user_id,
          client_id: grant.client_id,
          scope: grant.scope,
          grant_revoked_at: grant.revoked_at,
          game_slug: client.game_slug,
          client_name: client.name,
          handle: reader.handle,
          display_name: reader.display_name,
          portrait_url: reader.portrait_url,
          timezone: reader.timezone,
          suspended: reader.suspended,
        }],
      };
    }
    if (sql === oauthQueries.revokeToken) {
      const token = tokens.find((row) => row.token_hash === params[0] && !row.revoked_at);
      if (!token) return { rows: [] };
      token.revoked_at = new Date();
      return { rows: [token] };
    }
    if (sql === oauthQueries.revokeGrantTokens) {
      tokens.forEach((token) => {
        if (token.grant_id === params[0] && !token.revoked_at) token.revoked_at = new Date();
      });
      return { rows: [] };
    }
    if (sql === oauthQueries.revokeGrant) {
      const grant = grants.find((row) => row.grant_id === params[0] && !row.revoked_at);
      if (!grant) return { rows: [] };
      grant.revoked_at = new Date();
      return { rows: [grant] };
    }
    if (sql === oauthQueries.listGrantsForUser) {
      return {
        rows: grants
          .filter((grant) => grant.user_id === params[0] && !grant.revoked_at)
          .map((grant) => ({ ...grant, name: client.name, game_slug: client.game_slug })),
      };
    }
    if (sql === oauthQueries.revokeUserTokens) {
      const ids = grants.filter((grant) => grant.user_id === params[0]).map((grant) => grant.grant_id);
      tokens.forEach((token) => {
        if (ids.includes(token.grant_id) && !token.revoked_at) token.revoked_at = new Date();
      });
      return { rows: [] };
    }
    if (sql === oauthQueries.revokeUserGrants) {
      grants.forEach((grant) => {
        if (grant.user_id === params[0] && !grant.revoked_at) grant.revoked_at = new Date();
      });
      return { rows: [] };
    }
    return { rows: [] };
  });
};

const allow = async () => {
  const session = {};
  const view = await oauthService.authorizeView(authorizeInput, reader, session);
  const decided = await oauthService.decideConsent({
    user: reader,
    session,
    body: { ...authorizeInput, csrf: view.csrf, decision: 'allow' },
  });
  const url = new URL(decided.redirect);
  return { code: url.searchParams.get('code'), state: url.searchParams.get('state'), session, view };
};

describe('oauth service', () => {
  beforeEach(() => {
    grants = [];
    codes = [];
    tokens = [];
    nextGrant = 1;
    reader.suspended = false;
    jest.clearAllMocks();
    installQuery();
    scoreService.confirm.mockResolvedValue({ score_id: 9, game: { slug: 'factoroid' } });
  });

  test('rejects a client that is not set up', async () => {
    const view = await oauthService.authorizeView({
      ...authorizeInput,
      client_id: 'unknown-game',
    }, reader, {});
    expect(view).toMatchObject({
      ok: false,
      stay: true,
      error: 'unauthorized_client',
      message: 'This game is not set up with The Daily Score.',
    });
    await expect(oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code: 'unused',
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'unknown-game',
      code_verifier: verifier,
    })).rejects.toMatchObject({ status: 400, message: 'invalid_client' });
  });

  test('issues a code after consent and exchanges it with PKCE', async () => {
    const { code, state, view } = await allow();
    expect(view.status).toBe('consent');
    expect(view.user).toEqual({
      handle: 'ada',
      display_name: 'Ada',
      portrait_url: '/uploads/ada.png',
    });
    expect(view.user.email).toBeUndefined();
    expect(state).toBe('state-123');
    expect(code).toBeTruthy();
    expect(codes[0].code_hash).toBe(hashToken(code));
    expect(codes[0].code_hash).not.toBe(code);

    const tokensIssued = await oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'factoroid',
      code_verifier: verifier,
    });
    expect(tokensIssued.token_type).toBe('Bearer');
    expect(tokensIssued.expires_in).toBe(3600);
    expect(tokensIssued.scope).toBe('profile:read scores:write');
    expect(tokensIssued.access_token).toBeTruthy();
    expect(tokens.find((row) => row.kind === 'access').token_hash).toBe(hashToken(tokensIssued.access_token));

    await expect(oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'factoroid',
      code_verifier: verifier,
    })).rejects.toMatchObject({ status: 400, message: 'invalid_grant' });
  });

  test('rejects a bad verifier, missing PKCE, bad redirect, and missing state', async () => {
    const missingPkce = await oauthService.validateAuthorize({ ...authorizeInput, code_challenge: '' });
    expect(missingPkce.ok).toBe(false);
    expect(missingPkce.redirect).toContain('error=invalid_request');

    const missingState = await oauthService.validateAuthorize({ ...authorizeInput, state: '' });
    expect(missingState.redirect).toContain('error=invalid_request');

    const badRedirect = await oauthService.validateAuthorize({
      ...authorizeInput,
      redirect_uri: 'https://evil.example/oauth/callback',
    });
    expect(badRedirect.stay).toBe(true);
    expect(badRedirect.redirect).toBeUndefined();

    const { code } = await allow();
    await expect(oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'factoroid',
      code_verifier: 'b'.repeat(43),
    })).rejects.toMatchObject({ status: 400 });
  });

  test('rotates refresh tokens and revokes the grant when an old refresh is reused', async () => {
    const { code } = await allow();
    const first = await oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'factoroid',
      code_verifier: verifier,
    });
    const second = await oauthService.exchangeCode({
      grant_type: 'refresh_token',
      refresh_token: first.refresh_token,
      client_id: 'factoroid',
    });
    expect(second.refresh_token).not.toBe(first.refresh_token);
    await expect(oauthService.exchangeCode({
      grant_type: 'refresh_token',
      refresh_token: first.refresh_token,
      client_id: 'factoroid',
    })).rejects.toMatchObject({ status: 400 });
    await expect(oauthService.loadPartnerToken(second.access_token)).rejects.toMatchObject({ status: 401 });
  });

  test('reads public profile fields and leaves a Factoroid paste unrecognized', async () => {
    const { code } = await allow();
    const issued = await oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'factoroid',
      code_verifier: verifier,
    });
    const row = await oauthService.loadPartnerToken(issued.access_token);
    expect(await oauthService.partnerProfile(row)).toEqual({
      handle: 'ada',
      display_name: 'Ada',
      portrait_url: '/uploads/ada.png',
    });
    const paste = [
      'https://factoroid.io',
      'Sunday, December 27',
      '1000/1000',
      'I reached the Exosphere! 🌕',
    ].join('\n');
    await expect(oauthService.partnerPost(row, paste, 'https://factoroid.io'))
      .rejects.toMatchObject({ status: 400, message: 'Unrecognized result' });
    expect(scoreService.confirm).not.toHaveBeenCalled();
    await expect(oauthService.partnerPost(row, 'Wordle 1,627 4/6\n⬛⬛⬛🟨⬛\n⬛🟨🟨⬛⬛\n🟨⬛⬛⬛⬛\n🟩🟩🟩🟩🟩'))
      .rejects.toMatchObject({ status: 400, message: 'Unrecognized result' });
  });

  test('disconnect and suspend stop the token', async () => {
    const { code } = await allow();
    const issued = await oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'factoroid',
      code_verifier: verifier,
    });
    await oauthService.disconnect(4, 'factoroid');
    await expect(oauthService.loadPartnerToken(issued.access_token)).rejects.toMatchObject({ status: 401 });

    grants = [];
    codes = [];
    tokens = [];
    const again = await allow();
    const next = await oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code: again.code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'factoroid',
      code_verifier: verifier,
    });
    reader.suspended = true;
    await expect(oauthService.loadPartnerToken(next.access_token)).rejects.toMatchObject({
      status: 403,
      message: 'Account is suspended',
    });
  });

  test('lets only the owner authorize a pending app and blocks score posts until a slug is bound', async () => {
    const pendingInput = { ...authorizeInput, client_id: 'pending-game' };
    const ownerView = await oauthService.authorizeView(pendingInput, reader, {});
    expect(ownerView.status).toBe('consent');

    const other = { ...reader, user_id: 9, handle: 'bea' };
    const blocked = await oauthService.authorizeView(pendingInput, other, {});
    expect(blocked).toMatchObject({
      ok: false,
      stay: true,
      message: 'This game is still in review.',
    });

    await expect(oauthService.partnerPost({
      user_id: 4,
      scope: 'profile:read scores:write',
      game_slug: null,
      timezone: 'UTC',
    }, 'https://factoroid.io')).rejects.toMatchObject({ status: 400, message: 'Unrecognized result' });
  });

  test('blocks authorize for a rejected app, including the owner', async () => {
    const rejectedInput = { ...authorizeInput, client_id: 'rejected-game' };
    const blocked = await oauthService.authorizeView(rejectedInput, reader, {});
    expect(blocked).toMatchObject({
      ok: false,
      stay: true,
      message: 'This game is not approved.',
    });
  });

  test('requires the current client secret when the app has one', async () => {
    const secretInput = { ...authorizeInput, client_id: 'secret-game' };
    const session = {};
    const view = await oauthService.authorizeView(secretInput, reader, session);
    const decided = await oauthService.decideConsent({
      user: reader,
      session,
      body: { ...secretInput, csrf: view.csrf, decision: 'allow' },
    });
    const code = new URL(decided.redirect).searchParams.get('code');
    await expect(oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'secret-game',
      code_verifier: verifier,
    })).rejects.toMatchObject({ status: 400, message: 'invalid_client' });
    await expect(oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'secret-game',
      client_secret: 'dss_wrong',
      code_verifier: verifier,
    })).rejects.toMatchObject({ status: 400, message: 'invalid_client' });
    const issued = await oauthService.exchangeCode({
      grant_type: 'authorization_code',
      code,
      redirect_uri: authorizeInput.redirect_uri,
      client_id: 'secret-game',
      client_secret: 'dss_live',
      code_verifier: verifier,
    });
    expect(issued.access_token).toBeTruthy();
    await expect(oauthService.exchangeCode({
      grant_type: 'refresh_token',
      refresh_token: issued.refresh_token,
      client_id: 'secret-game',
    })).rejects.toMatchObject({ status: 400, message: 'invalid_client' });
  });

  test('consent without the synchronizer token issues no code', async () => {
    const session = {};
    await oauthService.authorizeView(authorizeInput, reader, session);
    await expect(oauthService.decideConsent({
      user: reader,
      session,
      body: { ...authorizeInput, csrf: 'nope', decision: 'allow' },
    })).rejects.toMatchObject({ status: 403 });
    expect(codes).toEqual([]);
  });
});
