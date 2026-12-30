jest.mock('../../server/services/oauthService', () => ({
  loadPartnerToken: jest.fn(),
  partnerPost: jest.fn(),
}));

const oauthService = require('../../server/services/oauthService');
const oauthRouter = require('../../server/routes/oauth');

const invoke = (method, url, extra = {}) => {
  const router = oauthRouter();
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      query: {},
      body: extra.body,
      headers: extra.headers || {},
      get(name) {
        const key = String(name || '').toLowerCase();
        return this.headers[key] || this.headers[name];
      },
      session: {},
      ip: '127.0.0.1',
      app: { get: () => 1 },
      isAuthenticated: () => false,
    };
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(name, value) {
        this.headers[name] = value;
      },
      getHeader(name) {
        return this.headers[name];
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ status: this.statusCode || 200, body: payload });
        return this;
      },
    };
    router(req, res, (err) => {
      if (err) resolve({ status: err.status || 500, body: { error: err.message } });
      else resolve({ status: res.statusCode || 200, body: res.body });
    });
  });
};

describe('oauth score routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    oauthService.loadPartnerToken.mockResolvedValue({
      user_id: 4,
      scope: 'profile:read scores:write',
      game_slug: 'factoroid',
    });
  });

  test('files a Factoroid paste and rejects Wordle', async () => {
    oauthService.partnerPost.mockResolvedValueOnce({ score_id: 9, game: { slug: 'factoroid' } });
    const filed = await invoke('POST', '/scores', {
      headers: { authorization: 'Bearer access-token', origin: 'https://factoroid.io' },
      body: { paste: 'https://factoroid.io\nSunday, December 27\n1000/1000\nI reached the Exosphere! 🌕', score: 12 },
    });
    expect(filed.status).toBe(201);
    expect(oauthService.partnerPost).toHaveBeenCalledWith(
      expect.objectContaining({ game_slug: 'factoroid' }),
      expect.stringContaining('factoroid.io'),
      'https://factoroid.io'
    );

    const err = new Error('Unrecognized result');
    err.status = 400;
    oauthService.partnerPost.mockRejectedValueOnce(err);
    const wordle = await invoke('POST', '/scores', {
      headers: { authorization: 'Bearer access-token' },
      body: { paste: 'Wordle 1,627 4/6' },
    });
    expect(wordle.status).toBe(400);
  });

  test('returns 409 when the puzzle is already filed', async () => {
    const err = new Error("you've already uploaded this score");
    err.status = 409;
    oauthService.partnerPost.mockRejectedValue(err);
    const duplicate = await invoke('POST', '/scores', {
      headers: { authorization: 'Bearer access-token' },
      body: { paste: 'https://factoroid.io' },
    });
    expect(duplicate.status).toBe(409);
  });
});
