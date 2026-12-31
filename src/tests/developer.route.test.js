jest.mock('../../server/services/developerService', () => ({
  listApps: jest.fn(),
  createApp: jest.fn(),
  getApp: jest.fn(),
  updateApp: jest.fn(),
  regenerateSecret: jest.fn(),
  deleteApp: jest.fn(),
}));

jest.mock('../../server/services/developerSupportService', () => ({
  listMine: jest.fn(),
  file: jest.fn(),
  addMessage: jest.fn(),
}));

const developerService = require('../../server/services/developerService');
const developerSupportService = require('../../server/services/developerSupportService');
const developerRouter = require('../../server/routes/developer');

const invoke = (method, url, extra = {}) => {
  const router = developerRouter();
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      body: extra.body,
      headers: {},
      query: {},
      isAuthenticated: () => extra.authenticated === true,
      user: extra.user || { user_id: 4 },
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

describe('developer routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects a guest', async () => {
    const guest = await invoke('GET', '/apps');
    expect(guest.status).toBe(401);
  });

  test('creates an app for a signed-in developer', async () => {
    developerService.createApp.mockResolvedValue({ app: { client_id: 'ds_abc', review_status: 'pending' } });
    const created = await invoke('POST', '/apps', {
      authenticated: true,
      body: { name: 'Daily Puzzle' },
    });
    expect(created.status).toBe(201);
    expect(created.body.app.client_id).toBe('ds_abc');
  });

  test('files a support request for a signed-in developer', async () => {
    developerSupportService.file.mockResolvedValue({ request: { support_request_id: 3 } });
    const filed = await invoke('POST', '/support', {
      authenticated: true,
      body: { subject: 'PKCE', body: 'Need help with PKCE.' },
    });
    expect(filed.status).toBe(201);
    expect(developerSupportService.file).toHaveBeenCalledWith(4, { subject: 'PKCE', body: 'Need help with PKCE.' });
  });

  test('regenerates a client secret for a signed-in developer', async () => {
    developerService.regenerateSecret.mockResolvedValue({
      app: { client_id: 'ds_abc', has_client_secret: true },
      client_secret: 'dss_new',
    });
    const rotated = await invoke('POST', '/apps/ds_abc/secret', { authenticated: true });
    expect(rotated.status).toBe(200);
    expect(rotated.body.client_secret).toBe('dss_new');
    expect(developerService.regenerateSecret).toHaveBeenCalledWith(4, 'ds_abc');
  });

  test('deletes an app for a signed-in developer', async () => {
    developerService.deleteApp.mockResolvedValue({ deleted: true });
    const removed = await invoke('DELETE', '/apps/ds_abc', { authenticated: true });
    expect(removed.status).toBe(200);
    expect(developerService.deleteApp).toHaveBeenCalledWith(4, 'ds_abc');
  });

  test('adds a follow-up support message', async () => {
    developerSupportService.addMessage.mockResolvedValue({ message: { message_id: 2, body: 'Still stuck.' } });
    const sent = await invoke('POST', '/support/3/messages', {
      authenticated: true,
      body: { body: 'Still stuck.' },
    });
    expect(sent.status).toBe(201);
    expect(developerSupportService.addMessage).toHaveBeenCalledWith(4, '3', { body: 'Still stuck.' });
  });
});
