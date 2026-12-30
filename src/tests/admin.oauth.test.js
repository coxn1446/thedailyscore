jest.mock('../../server/services/adminService', () => ({
  listRequests: jest.fn(),
  listFeatures: jest.fn(),
  unseenCount: jest.fn(),
  markSeen: jest.fn(),
  setHidden: jest.fn(),
  replyTo: jest.fn(),
  listCommentReports: jest.fn(),
}));

jest.mock('../../server/services/bugService', () => ({
  list: jest.fn(),
}));

jest.mock('../../server/services/developerService', () => ({
  listAdminApps: jest.fn(),
  approveApp: jest.fn(),
  rejectApp: jest.fn(),
}));

jest.mock('../../server/services/developerSupportService', () => ({
  addMessage: jest.fn(),
}));

const developerService = require('../../server/services/developerService');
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

describe('admin oauth client routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects a reader who is not an admin', async () => {
    const reader = await invoke('GET', '/oauth-clients', { authenticated: true });
    expect(reader.status).toBe(403);
  });

  test('approves a pending app for an admin', async () => {
    developerService.approveApp.mockResolvedValue({ app: { client_id: 'ds_abc', review_status: 'approved' } });
    const admin = await invoke('POST', '/oauth-clients/ds_abc/approve', {
      authenticated: true,
      user: { user_id: 1, is_admin: true },
      body: { game_slug: 'wordle' },
    });
    expect(admin.status).toBe(200);
    expect(developerService.approveApp).toHaveBeenCalledWith('ds_abc', 'wordle');
  });

  test('marks a pending app not approved for an admin', async () => {
    developerService.rejectApp.mockResolvedValue({
      app: { client_id: 'ds_abc', review_status: 'rejected', review_note: 'Not a fit.' },
    });
    const admin = await invoke('POST', '/oauth-clients/ds_abc/reject', {
      authenticated: true,
      user: { user_id: 1, is_admin: true },
      body: { review_note: 'Not a fit.' },
    });
    expect(admin.status).toBe(200);
    expect(developerService.rejectApp).toHaveBeenCalledWith('ds_abc', 'Not a fit.');
  });
});
