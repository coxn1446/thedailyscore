jest.mock('../../server/services/oauthService', () => ({
  listGrants: jest.fn(),
  disconnect: jest.fn(),
  loadPartnerToken: jest.fn(),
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
      session: {},
      params: extra.params,
      isAuthenticated: () => extra.authenticated === true,
      user: extra.user || { user_id: 4, suspended: false },
    };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ status: this.statusCode || 200, body: payload });
        return this;
      },
    };
    router.handle
      ? router.handle(req, res, (err) => {
        if (err) resolve({ status: err.status || 500, body: { error: err.message } });
        else resolve({ status: res.statusCode || 200, body: res.body });
      })
      : router(req, res, (err) => {
        if (err) resolve({ status: err.status || 500, body: { error: err.message } });
        else resolve({ status: res.statusCode || 200, body: res.body });
      });
  });
};

describe('oauth revoke routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('lists connected games and disconnects Factoroid', async () => {
    oauthService.listGrants.mockResolvedValue({
      grants: [{ client_id: 'factoroid', name: 'Factoroid' }],
    });
    const listed = await invoke('GET', '/grants', { authenticated: true });
    expect(listed.status).toBe(200);
    expect(listed.body.grants[0].client_id).toBe('factoroid');

    oauthService.disconnect.mockResolvedValue({ ok: true });
    const revoked = await invoke('DELETE', '/grants/factoroid', { authenticated: true });
    expect(revoked.status).toBe(200);
    expect(oauthService.disconnect).toHaveBeenCalledWith(4, 'factoroid');
  });
});
