jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(),
  query: jest.fn(),
}));

jest.mock('../../server/services/notificationService', () => ({
  notifyReply: jest.fn().mockResolvedValue({ notification_id: 1 }),
}));

const { isDbHealthy, query } = require('../../server/db');
const gameRequestQueries = require('../../server/queries/gameRequestQueries');
const bugQueries = require('../../server/queries/bugQueries');
const featureRequestQueries = require('../../server/queries/featureRequestQueries');
const developerSupportQueries = require('../../server/queries/developerSupportQueries');
const notificationService = require('../../server/services/notificationService');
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
      .mockResolvedValueOnce({ rows: [{ count: 3 }] })
      .mockResolvedValueOnce({ rows: [{ count: 5 }] });
    const unseen = await adminService.unseenCount();
    expect(unseen).toEqual({ count: 15 });
    expect(query).toHaveBeenCalledWith(gameRequestQueries.countUnseen);
    expect(query).toHaveBeenCalledWith(bugQueries.countUnseen);
    expect(query).toHaveBeenCalledWith(featureRequestQueries.countUnseen);
    expect(query).toHaveBeenCalledWith(require('../../server/queries/feedQueries').countUnseenCommentReports);
    expect(query).toHaveBeenCalledWith(developerSupportQueries.countUnseen);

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

  test('lists developer support newest first with the submitter', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === developerSupportQueries.listRequests) {
        return {
          rows: [{
            support_request_id: '3',
            user_id: 4,
            subject: 'Redirect URI',
            body: 'Need a redirect example.',
            seen: false,
            created_at: '2026-12-27T18:00:00.000Z',
            handle: 'ada',
            display_name: 'Ada',
          }],
        };
      }
      if (sql === developerSupportQueries.listMessagesForRequests) {
        return {
          rows: [{
            message_id: 1,
            support_request_id: 3,
            author_user_id: 4,
            body: 'Need a redirect example.',
            created_at: '2026-12-27T18:00:00.000Z',
            handle: 'ada',
            display_name: 'Ada',
            portrait_url: null,
            is_admin: false,
          }],
        };
      }
      return { rows: [] };
    });
    const payload = await adminService.listSupport();
    expect(query).toHaveBeenCalledWith(developerSupportQueries.listRequests, [false]);
    expect(payload.requests[0]).toMatchObject({
      support_request_id: 3,
      subject: 'Redirect URI',
      body: 'Need a redirect example.',
      seen: false,
      handle: 'ada',
      display_name: 'Ada',
    });
    expect(payload.requests[0].messages[0].body).toBe('Need a redirect example.');
  });

  test('saves a bug reply and notifies the filer', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ bug_report_id: 9, user_id: 4, message: 'Game not recognized', reply: null }] })
      .mockResolvedValueOnce({
        rows: [{
          bug_report_id: 9,
          user_id: 4,
          reply: 'Size It Up is fixed.',
          replied_at: '2026-12-24T18:00:00.000Z',
        }],
      });
    const saved = await adminService.replyTo('bug', 9, 1, { body: 'Size It Up is fixed.' });
    expect(saved.reply).toBe('Size It Up is fixed.');
    expect(query).toHaveBeenCalledWith(bugQueries.findReport, [9]);
    expect(query).toHaveBeenCalledWith(bugQueries.saveReply, [9, 'Size It Up is fixed.']);
    expect(notificationService.notifyReply).toHaveBeenCalledWith({
      userId: 4,
      actorId: 1,
      kind: 'bug_report_reply',
      body: 'Size It Up is fixed.',
    });
    await expect(adminService.replyTo('bug', 9, 1, { body: '   ' })).rejects.toMatchObject({
      status: 400,
      message: 'A reply is required',
    });
  });
});
