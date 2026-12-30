jest.mock('../../server/services/streakService', () => ({
  list: jest.fn(),
}));

const streakService = require('../../server/services/streakService');
const streakRouter = require('../../server/routes/streaks');

const invoke = (method, url, extra = {}) => {
  const router = streakRouter();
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

describe('streak routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('reads global streaks without a session and keeps friends signed in', async () => {
    streakService.list.mockResolvedValue({ scope: 'everyone', today: '2026-12-29', streaks: [] });
    const global = await invoke('GET', '/', { query: { tz: 'America/Chicago' } });
    expect(global.status).toBe(200);
    expect(streakService.list).toHaveBeenCalledWith(null, { tz: 'America/Chicago' });

    const friends = await invoke('GET', '/', { query: { scope: 'friends' } });
    expect(friends.status).toBe(401);
    expect(streakService.list).toHaveBeenCalledTimes(1);
  });
});
