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

describe('oauth profile routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns public profile fields and hides email', async () => {
    oauthService.loadPartnerToken.mockResolvedValue({
      user_id: 4,
      scope: 'profile:read scores:write',
      handle: 'ada',
    });
    oauthService.partnerProfile.mockResolvedValue({
      handle: 'ada',
      display_name: 'Ada',
      portrait_url: null,
    });
    const profile = await invoke('GET', '/profile', {
      headers: { authorization: 'Bearer access-token' },
    });
    expect(profile.status).toBe(200);
    expect(profile.body).toEqual({
      handle: 'ada',
      display_name: 'Ada',
      portrait_url: null,
    });
    expect(profile.body.email).toBeUndefined();
  });

  test('rejects a missing bearer token', async () => {
    const guest = await invoke('GET', '/profile');
    expect(guest.status).toBe(401);
    expect(oauthService.partnerProfile).not.toHaveBeenCalled();
  });
});
