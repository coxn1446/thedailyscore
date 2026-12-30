jest.mock('../../server/services/oauthService', () => ({
  loadPartnerToken: jest.fn(),
  partnerProfile: jest.fn(),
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
      isAuthenticated: () => false,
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
    router(req, res, (err) => {
      if (err) resolve({ status: err.status || 500, body: { error: err.message } });
      else resolve({ status: res.statusCode || 200, body: res.body });
    });
  });
};

describe('oauth suspended partner', () => {
  test('returns 403 when the token owner is suspended', async () => {
    const err = new Error('Account is suspended');
    err.status = 403;
    oauthService.loadPartnerToken.mockRejectedValue(err);
    const profile = await invoke('GET', '/profile', {
      headers: { authorization: 'Bearer access-token' },
    });
    expect(profile.status).toBe(403);
    expect(profile.body.error).toBe('Account is suspended');
    expect(oauthService.partnerProfile).not.toHaveBeenCalled();
  });
});
