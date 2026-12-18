jest.mock('../../server/services/blockService', () => ({
  list: jest.fn(),
  block: jest.fn(),
  unblock: jest.fn(),
}));

const blockService = require('../../server/services/blockService');
const blockRouter = require('../../server/routes/blocks');

const invoke = (method, url, extra = {}) => {
  const router = blockRouter();
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      params: {},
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

describe('block routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects a guest and blocks for a signed-in reader', async () => {
    const guest = await invoke('POST', '/8');
    expect(guest.status).toBe(401);
    expect(blockService.block).not.toHaveBeenCalled();

    blockService.block.mockResolvedValue({ blocked: true, user: { user_id: 8, handle: 'bea' } });
    const saved = await invoke('POST', '/8', { authenticated: true, user: { user_id: 4 } });
    expect(saved.status).toBe(201);
    expect(blockService.block).toHaveBeenCalledWith(4, 8);
  });
});
