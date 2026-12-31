jest.mock('../../server/services/adminService', () => ({
  listRequests: jest.fn(),
  listFeatures: jest.fn(),
  unseenCount: jest.fn(),
  markSeen: jest.fn(),
  setHidden: jest.fn(),
  replyTo: jest.fn(),
}));

jest.mock('../../server/services/developerSupportService', () => ({
  addMessage: jest.fn(),
}));

const adminService = require('../../server/services/adminService');
const adminRouter = require('../../server/routes/admin');

const invoke = (method, url, extra = {}) => {
  const router = adminRouter();
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      body: extra.body,
      headers: {},
      query: extra.query,
      isAuthenticated: () => extra.authenticated === true,
      user: extra.user || { user_id: 4, is_admin: false },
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
    });
  });
};

describe('admin routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects a guest and a reader who is not an admin', async () => {
    const guest = await invoke('GET', '/requests');
    const reader = await invoke('GET', '/requests', { authenticated: true });
    expect(guest.status).toBe(401);
    expect(reader.status).toBe(403);
    expect(reader.body.error).toBe('Not an admin');
    expect(adminService.listRequests).not.toHaveBeenCalled();
  });

  test('lists requests, counts unseen, and marks them seen for an admin', async () => {
    const admin = { authenticated: true, user: { user_id: 1, is_admin: true } };
    adminService.listRequests.mockResolvedValue({ requests: [] });
    adminService.unseenCount.mockResolvedValue({ count: 1 });
    adminService.markSeen.mockResolvedValue({ count: 0 });

    const listed = await invoke('GET', '/requests', admin);
    const unseen = await invoke('GET', '/requests/unseen', admin);
    const seen = await invoke('POST', '/requests/seen', admin);

    expect(listed.body).toEqual({ requests: [] });
    expect(unseen.body).toEqual({ count: 1 });
    expect(seen.body).toEqual({ count: 0 });
    expect(adminService.listRequests).toHaveBeenCalled();
    expect(adminService.unseenCount).toHaveBeenCalled();
    expect(adminService.markSeen).toHaveBeenCalled();
  });

  test('lists feature requests only for an admin', async () => {
    const reader = await invoke('GET', '/features', { authenticated: true });
    expect(reader.status).toBe(403);
    expect(adminService.listFeatures).not.toHaveBeenCalled();

    adminService.listFeatures.mockResolvedValue({ features: [] });
    const admin = await invoke('GET', '/features', {
      authenticated: true,
      user: { user_id: 1, is_admin: true },
    });
    expect(admin.body).toEqual({ features: [] });
    expect(adminService.listFeatures).toHaveBeenCalled();

    const hiddenList = await invoke('GET', '/features', {
      authenticated: true,
      user: { user_id: 1, is_admin: true },
      query: { hidden: '1' },
    });
    expect(hiddenList.body).toEqual({ features: [] });
    expect(adminService.listFeatures).toHaveBeenCalledWith({ hidden: true });
  });

  test('hides a game request for an admin', async () => {
    adminService.setHidden.mockResolvedValue({ hidden: true });
    const hidden = await invoke('POST', '/requests/3/hidden', {
      authenticated: true,
      user: { user_id: 1, is_admin: true },
      body: { hidden: true },
    });
    expect(hidden.body).toEqual({ hidden: true });
    expect(adminService.setHidden).toHaveBeenCalledWith('game', '3', true);
  });

  test('replies to a bug report for an admin', async () => {
    adminService.replyTo.mockResolvedValue({ reply: 'Size It Up is fixed.', replied_at: '2026-12-24T18:00:00.000Z' });
    const replied = await invoke('POST', '/bugs/9/reply', {
      authenticated: true,
      user: { user_id: 1, is_admin: true },
      body: { body: 'Size It Up is fixed.' },
    });
    expect(replied.body).toEqual({ reply: 'Size It Up is fixed.', replied_at: '2026-12-24T18:00:00.000Z' });
    expect(adminService.replyTo).toHaveBeenCalledWith('bug', '9', 1, { body: 'Size It Up is fixed.' });
  });
});
