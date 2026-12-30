jest.mock('../../server/services/hillService', () => ({
  list: jest.fn(),
}));

const hillService = require('../../server/services/hillService');
const hillRouter = require('../../server/routes/hill');

const invoke = (method, url, extra = {}) => {
  const router = hillRouter();
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      query: extra.query || {},
      headers: {},
      isAuthenticated: () => extra.authenticated === true,
      user: extra.user || { user_id: 4, timezone: 'America/New_York' },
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

describe('hill routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('reads global kings without a session and keeps friends signed in', async () => {
    hillService.list.mockResolvedValue({ scope: 'everyone', today: '2026-12-29', kings: [] });
    const global = await invoke('GET', '/', { query: { tz: 'America/Chicago' } });
    expect(global.status).toBe(200);
    expect(hillService.list).toHaveBeenCalledWith(null, { tz: 'America/Chicago' });

    const friends = await invoke('GET', '/', { query: { scope: 'friends' } });
    expect(friends.status).toBe(401);
    expect(hillService.list).toHaveBeenCalledTimes(1);
  });
});
