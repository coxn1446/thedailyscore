jest.mock('../../server/db', () => {
  const query = jest.fn();
  return {
    isDbHealthy: jest.fn(() => true),
    query,
    withTransaction: jest.fn(async (fn) => fn({ query })),
  };
});

jest.mock('../../server/services/oauthService', () => ({
  invalidateOriginCache: jest.fn(),
}));

const { query } = require('../../server/db');
const oauthQueries = require('../../server/queries/oauthQueries');
const scoreQueries = require('../../server/queries/scoreQueries');
const developerService = require('../../server/services/developerService');

const ownerApp = {
  client_id: 'ds_abc',
  name: 'Daily Puzzle',
  game_slug: null,
  redirect_uris: ['https://puzzle.example/oauth/callback'],
  allowed_origins: ['https://puzzle.example'],
  owner_user_id: 4,
  requested_game_name: 'Daily Puzzle',
  review_status: 'pending',
  created_at: '2026-12-27T00:00:00.000Z',
};

describe('developer service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('creates a live pending client for the signed-in developer', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === oauthQueries.insertClient) {
        return {
          rows: [{
            ...ownerApp,
            client_id: params[0],
            name: params[1],
            redirect_uris: params[2],
            allowed_origins: params[3],
            owner_user_id: params[4],
            requested_game_name: params[5],
            client_secret_hash: params[6],
          }],
        };
      }
      return { rows: [] };
    });

    const payload = await developerService.createApp(4, {
      name: 'Daily Puzzle',
      requested_game_name: 'Daily Puzzle',
      allowed_origin: 'https://puzzle.example',
      redirect_uris: ['https://puzzle.example/oauth/callback'],
    });
    expect(payload.app.client_id).toMatch(/^ds_/);
    expect(payload.app.review_status).toBe('pending');
    expect(payload.app.game_slug).toBeNull();
    expect(payload.client_secret).toMatch(/^dss_/);
    expect(payload.app.has_client_secret).toBe(true);
    expect(payload.app.client_secret).toBeUndefined();
    expect(payload.app.client_secret_hash).toBeUndefined();
  });

  test('rejects a redirect that does not match the origin', async () => {
    await expect(developerService.createApp(4, {
      name: 'Daily Puzzle',
      requested_game_name: 'Daily Puzzle',
      allowed_origin: 'https://puzzle.example',
      redirect_uris: ['https://evil.example/oauth/callback'],
    })).rejects.toMatchObject({ status: 400, message: 'Redirect URI must match an origin' });
  });

  test('accepts a second origin and a matching redirect', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === oauthQueries.insertClient) {
        return {
          rows: [{
            ...ownerApp,
            client_id: params[0],
            name: params[1],
            redirect_uris: params[2],
            allowed_origins: params[3],
            owner_user_id: params[4],
            requested_game_name: params[5],
          }],
        };
      }
      return { rows: [] };
    });
    const payload = await developerService.createApp(4, {
      name: 'Daily Puzzle',
      requested_game_name: 'Daily Puzzle',
      allowed_origins: ['https://puzzle.example', 'https://www.puzzle.example'],
      redirect_uris: [
        'https://puzzle.example/oauth/callback',
        'https://www.puzzle.example/oauth/callback',
      ],
    });
    expect(payload.app.allowed_origins).toEqual(['https://puzzle.example', 'https://www.puzzle.example']);
  });

  test('deletes an owned app', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === oauthQueries.findClient) return { rows: [ownerApp] };
      if (sql === oauthQueries.deleteClientForOwner) return { rows: [{ client_id: 'ds_abc' }] };
      return { rows: [] };
    });
    await expect(developerService.deleteApp(4, 'ds_abc')).resolves.toEqual({ deleted: true });
  });

  test('hides another developer’s app on delete', async () => {
    query.mockResolvedValue({ rows: [ownerApp] });
    await expect(developerService.deleteApp(9, 'ds_abc')).rejects.toMatchObject({ status: 404 });
  });

  test('explains why an origin is not valid', async () => {
    await expect(developerService.createApp(4, {
      name: 'Daily Puzzle',
      requested_game_name: 'Daily Puzzle',
      allowed_origin: 'https://puzzle.example/play',
      redirect_uris: ['https://puzzle.example/oauth/callback'],
    })).rejects.toMatchObject({ status: 400, message: 'Origin cannot include a path' });

    await expect(developerService.createApp(4, {
      name: 'Daily Puzzle',
      requested_game_name: 'Daily Puzzle',
      allowed_origin: 'http://puzzle.example',
      redirect_uris: ['http://puzzle.example/oauth/callback'],
    })).rejects.toMatchObject({
      status: 400,
      message: 'Origin must use https, except http://localhost while developing',
    });
  });

  test('hides another developer’s app', async () => {
    query.mockResolvedValue({ rows: [ownerApp] });
    await expect(developerService.getApp(9, 'ds_abc')).rejects.toMatchObject({ status: 404 });
  });

  test('returns an owned app without the client secret', async () => {
    query.mockResolvedValue({
      rows: [{ ...ownerApp, client_secret_hash: 'abc123' }],
    });
    const payload = await developerService.getApp(4, 'ds_abc');
    expect(payload.app.has_client_secret).toBe(true);
    expect(payload.app.client_secret).toBeUndefined();
    expect(payload.app.client_secret_hash).toBeUndefined();
  });

  test('regenerates a client secret for the owner', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === oauthQueries.findClient) {
        return { rows: [{ ...ownerApp, client_secret_hash: 'old-hash' }] };
      }
      if (sql === oauthQueries.updateClientSecretForOwner) {
        return { rows: [{ ...ownerApp, client_secret_hash: params[2] }] };
      }
      return { rows: [] };
    });
    const payload = await developerService.regenerateSecret(4, 'ds_abc');
    expect(payload.client_secret).toMatch(/^dss_/);
    expect(payload.app.has_client_secret).toBe(true);
    expect(payload.app.client_secret_hash).toBeUndefined();
  });

  test('hides another developer’s app on secret regenerate', async () => {
    query.mockResolvedValue({ rows: [ownerApp] });
    await expect(developerService.regenerateSecret(9, 'ds_abc')).rejects.toMatchObject({ status: 404 });
  });

  test('approves an app by binding a catalog slug', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === scoreQueries.findGameBySlug) {
        return { rows: params[0] === 'wordle' ? [{ slug: 'wordle', name: 'Wordle' }] : [] };
      }
      if (sql === oauthQueries.findClient) return { rows: [ownerApp] };
      if (sql === oauthQueries.approveClient) {
        return { rows: [{ ...ownerApp, game_slug: params[1], review_status: 'approved' }] };
      }
      return { rows: [] };
    });
    const payload = await developerService.approveApp('ds_abc', 'wordle');
    expect(payload.app.review_status).toBe('approved');
    expect(payload.app.game_slug).toBe('wordle');
  });

  test('rejects an app with a required message', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === oauthQueries.findClient) return { rows: [ownerApp] };
      if (sql === oauthQueries.rejectClient) {
        return { rows: [{ ...ownerApp, review_status: 'rejected', review_note: params[1] }] };
      }
      return { rows: [] };
    });
    await expect(developerService.rejectApp('ds_abc', '  ')).rejects.toMatchObject({
      status: 400,
      message: 'A message is required',
    });
    const payload = await developerService.rejectApp('ds_abc', 'This game is not a fit.');
    expect(payload.app.review_status).toBe('rejected');
    expect(payload.app.review_note).toBe('This game is not a fit.');
  });

  test('returns a rejected app to pending when the owner saves it', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === oauthQueries.findClient) {
        return { rows: [{ ...ownerApp, review_status: 'rejected', review_note: 'Not a fit.' }] };
      }
      if (sql === oauthQueries.updateClientForOwner) {
        return {
          rows: [{
            ...ownerApp,
            name: params[2],
            review_status: 'pending',
            review_note: null,
          }],
        };
      }
      return { rows: [] };
    });
    const payload = await developerService.updateApp(4, 'ds_abc', { name: 'Daily Puzzle' });
    expect(payload.app.review_status).toBe('pending');
    expect(payload.app.review_note).toBeNull();
  });
});
