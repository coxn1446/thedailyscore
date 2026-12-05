jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(),
  query: jest.fn(),
}));

const { isDbHealthy, query } = require('../../server/db');
const featureRequestQueries = require('../../server/queries/featureRequestQueries');
const featureRequestService = require('../../server/services/featureRequestService');

describe('featureRequestService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    isDbHealthy.mockReturnValue(true);
  });

  test('stores a feature for the signed-in reader', async () => {
    query.mockResolvedValue({
      rows: [{ feature_request_id: 8, body: 'Night charts', created_at: '2026-12-05T15:00:00.000Z' }],
    });
    const payload = await featureRequestService.file(4, { feature: ' Night charts ' });
    expect(payload.request.feature_request_id).toBe(8);
    expect(query).toHaveBeenCalledWith(featureRequestQueries.insertRequest, [4, 'Night charts']);
  });

  test('rejects an empty or oversized feature', async () => {
    await expect(featureRequestService.file(4, { feature: '  ' })).rejects.toMatchObject({
      status: 400,
      message: 'A feature is required',
    });
    await expect(featureRequestService.file(4, { feature: 'a'.repeat(501) })).rejects.toMatchObject({
      status: 400,
      message: 'A feature is required',
    });
    expect(query).not.toHaveBeenCalled();
  });
});
