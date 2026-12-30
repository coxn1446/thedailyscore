jest.mock('../../server/services/oauthService', () => ({
  authorizeView: jest.fn(),
  decideConsent: jest.fn(),
}));

const oauthService = require('../../server/services/oauthService');
const oauthRouter = require('../../server/routes/oauth');

const invoke = (method, url, extra = {}) => {
  const router = oauthRouter();
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      query: extra.query || {},
      body: extra.body,
      headers: extra.headers || {},
      session: extra.session || {},
      ip: '127.0.0.1',
      app: { get: () => 1 },
      isAuthenticated: () => extra.authenticated === true,
      user: extra.user || { user_id: 4, handle: 'ada', suspended: false },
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

describe('oauth authorize routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns consent for a signed-in reader and signed-out otherwise', async () => {
    oauthService.authorizeView.mockResolvedValueOnce({ ok: true, status: 'consent', csrf: 'abc' });
    const signedIn = await invoke('GET', '/authorize', {
      authenticated: true,
      query: { client_id: 'factoroid' },
    });
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.status).toBe('consent');

    oauthService.authorizeView.mockResolvedValueOnce({ ok: true, status: 'signed_out' });
    const guest = await invoke('GET', '/authorize', { query: { client_id: 'factoroid' } });
    expect(guest.body.status).toBe('signed_out');
  });

  test('keeps a bad client or redirect on Daily Score', async () => {
    oauthService.authorizeView.mockResolvedValue({
      ok: false,
      stay: true,
      error: 'unauthorized_client',
      message: 'This game is not set up with The Daily Score.',
    });
    const bad = await invoke('GET', '/authorize', { query: { client_id: 'nope' } });
    expect(bad.status).toBe(400);
    expect(bad.body.stay).toBe(true);
    expect(bad.body.redirect).toBeNull();
    expect(bad.body.error).toBe('This game is not set up with The Daily Score.');
  });

  test('rejects consent without a session', async () => {
    const denied = await invoke('POST', '/consent', { body: { decision: 'allow' } });
    expect(denied.status).toBe(401);
    expect(oauthService.decideConsent).not.toHaveBeenCalled();
  });
});
