jest.mock('../../server/services/oauthService', () => ({
  exchangeCode: jest.fn(),
  revokePresentedToken: jest.fn(),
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
      headers: {},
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

describe('oauth token routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns opaque tokens for a good PKCE exchange', async () => {
    oauthService.exchangeCode.mockResolvedValue({
      token_type: 'Bearer',
      expires_in: 3600,
      access_token: 'access',
      refresh_token: 'refresh',
      scope: 'profile:read scores:write',
    });
    const issued = await invoke('POST', '/token', {
      body: { grant_type: 'authorization_code', code: 'abc' },
    });
    expect(issued.status).toBe(200);
    expect(issued.body.access_token).toBe('access');
    expect(issued.body).not.toHaveProperty('email');
  });

  test('maps a bad verifier or replayed code to invalid_grant', async () => {
    const err = new Error('invalid_grant');
    err.status = 400;
    oauthService.exchangeCode.mockRejectedValue(err);
    const failed = await invoke('POST', '/token', { body: { grant_type: 'authorization_code' } });
    expect(failed.status).toBe(400);
    expect(failed.body.error).toBe('invalid_grant');
  });
});
