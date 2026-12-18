jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(),
  query: jest.fn(),
}));

const { isDbHealthy, query } = require('../../server/db');
const gameRequestQueries = require('../../server/queries/gameRequestQueries');
const bugQueries = require('../../server/queries/bugQueries');
const featureRequestQueries = require('../../server/queries/featureRequestQueries');
const adminService = require('../../server/services/adminService');

describe('adminService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    isDbHealthy.mockReturnValue(true);
  });

  test('lists requests newest first with the submitter', async () => {
    query.mockResolvedValue({
      rows: [{
        request_id: '3',
        game_name: 'Quordle',
        note: 'daily',
        seen: false,
        created_at: '2026-11-16T15:00:00.000Z',
        handle: 'ada',
        display_name: 'Ada',
      }],
    });
    const payload = await adminService.listRequests();
    expect(query).toHaveBeenCalledWith(gameRequestQueries.listRequests, [false]);
    expect(payload.requests[0]).toMatchObject({
      request_id: 3,
      game_name: 'Quordle',
      note: 'daily',
      seen: false,
      handle: 'ada',
      display_name: 'Ada',
    });
  });

  test('lists feature requests newest first with the submitter', async () => {
    query.mockResolvedValue({
      rows: [{
        feature_request_id: '8',
        body: 'Night charts',
        seen: false,
        created_at: '2026-12-05T15:00:00.000Z',
        handle: 'ada',
        display_name: 'Ada',
      }],
    });
    const payload = await adminService.listFeatures();
    expect(query).toHaveBeenCalledWith(featureRequestQueries.listRequests, [false]);
    expect(payload.features[0]).toMatchObject({
      feature_request_id: 8,
      body: 'Night charts',
      seen: false,
      handle: 'ada',
      display_name: 'Ada',
    });
  });

  test('counts unseen requests and marks them seen', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ count: 2 }] })
      .mockResolvedValueOnce({ rows: [{ count: 1 }] })
      .mockResolvedValueOnce({ rows: [{ count: 4 }] })
      .mockResolvedValueOnce({ rows: [{ count: 3 }] });
    const unseen = await adminService.unseenCount();
    expect(unseen).toEqual({ count: 10 });
    expect(query).toHaveBeenCalledWith(gameRequestQueries.countUnseen);
    expect(query).toHaveBeenCalledWith(bugQueries.countUnseen);
    expect(query).toHaveBeenCalledWith(featureRequestQueries.countUnseen);
    expect(query).toHaveBeenCalledWith(require('../../server/queries/feedQueries').countUnseenCommentReports);

    query.mockResolvedValue({ rows: [] });
    const cleared = await adminService.markSeen();
    expect(cleared).toEqual({ count: 0 });
    expect(query).toHaveBeenCalledWith(gameRequestQueries.markSeen);
    expect(query).toHaveBeenCalledWith(bugQueries.markSeen);
    expect(query).toHaveBeenCalledWith(featureRequestQueries.markSeen);
  });

  test('hides a feature request', async () => {
    query.mockResolvedValue({ rows: [{ hidden: true }] });
    const saved = await adminService.setHidden('feature', 8, true);
    expect(saved).toEqual({ hidden: true });
    expect(query).toHaveBeenCalledWith(featureRequestQueries.setHidden, [8, true]);
  });
});
