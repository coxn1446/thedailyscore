jest.mock('../../server/services/featureRequestService', () => ({
  file: jest.fn(),
}));

const featureRequestService = require('../../server/services/featureRequestService');
const featureRequestRouter = require('../../server/routes/featureRequests');

const invoke = (body, extra = {}) => {
  const router = featureRequestRouter();
  return new Promise((resolve) => {
    const req = {
      method: 'POST',
      url: '/',
      body,
      headers: {},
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

describe('feature request routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects a guest and files for a signed-in reader', async () => {
    const guest = await invoke({ feature: 'Night charts' });
    expect(guest.status).toBe(401);
    expect(featureRequestService.file).not.toHaveBeenCalled();

    featureRequestService.file.mockResolvedValue({ request: { feature_request_id: 8 } });
    const saved = await invoke({ feature: 'Night charts' }, { authenticated: true, user: { user_id: 4 } });
    expect(saved.status).toBe(201);
    expect(featureRequestService.file).toHaveBeenCalledWith(4, { feature: 'Night charts' });
  });
});
