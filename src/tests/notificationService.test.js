jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

jest.mock('../../server/services/pushService', () => ({
  notifyAdminRequest: jest.fn().mockResolvedValue({ sent: 0 }),
  notifyRequestReply: jest.fn().mockResolvedValue({ sent: 0 }),
}));

const { isDbHealthy, query } = require('../../server/db');
const notificationQueries = require('../../server/queries/notificationQueries');
const userQueries = require('../../server/queries/userQueries');
const pushService = require('../../server/services/pushService');
const notificationService = require('../../server/services/notificationService');

describe('notification service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    isDbHealthy.mockReturnValue(true);
  });

  test('stores a like for the author and skips a self notice', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === notificationQueries.findPrefs) {
        return { rows: [{ notifications: true, alert_likes: true }] };
      }
      return { rows: [{ notification_id: 3 }] };
    });
    const saved = await notificationService.record({
      userId: 4,
      actorId: 8,
      kind: 'like',
      scoreId: 9,
    });
    expect(saved.notification_id).toBe(3);
    expect(query).toHaveBeenCalledWith(notificationQueries.insertNotification, [4, 8, 'like', 9, null, null, null]);
    await expect(notificationService.record({ userId: 4, actorId: 4, kind: 'like', scoreId: 9 })).resolves.toBeNull();
  });

  test('lists notices and marks them read', async () => {
    query.mockResolvedValueOnce({
      rows: [{
        notification_id: 3,
        kind: 'like',
        score_id: 9,
        friendship_id: null,
        friendship_status: null,
        read_at: null,
        created_at: '2026-11-19T12:00:00.000Z',
        actor_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        portrait_url: null,
        slug: 'redactle',
        game_name: 'Redactle',
        puzzle_number: 1446,
      }],
    });
    const listed = await notificationService.list(4);
    expect(listed.notifications[0]).toMatchObject({
      kind: 'like',
      score_id: 9,
      read: false,
      actor: { handle: 'bea' },
      game: { slug: 'redactle', name: 'Redactle', puzzle_number: 1446 },
    });
    query.mockResolvedValueOnce({ rows: [{ count: 1 }] });
    await expect(notificationService.unreadCount(4)).resolves.toEqual({ count: 1 });
    query.mockResolvedValueOnce({ rows: [] });
    await expect(notificationService.markRead(4)).resolves.toEqual({ count: 0 });
    expect(query).toHaveBeenCalledWith(notificationQueries.markRead, [4]);
  });

  test('refuses a signed-out count when the database is down', async () => {
    isDbHealthy.mockReturnValue(false);
    await expect(notificationService.list(4)).rejects.toMatchObject({ status: 503 });
  });

  test('groups likes for one score and counts unread groups', async () => {
    const rows = [
      {
        notification_id: 5,
        kind: 'like',
        score_id: 9,
        friendship_id: null,
        friendship_status: null,
        read_at: null,
        created_at: '2026-12-01T12:00:00.000Z',
        actor_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        portrait_url: null,
        slug: 'krillion',
        game_name: 'Krillion',
        puzzle_number: 12,
      },
      {
        notification_id: 4,
        kind: 'like',
        score_id: 9,
        friendship_id: null,
        friendship_status: null,
        read_at: null,
        created_at: '2026-12-01T11:00:00.000Z',
        actor_id: 7,
        handle: 'cam',
        display_name: 'Cam',
        portrait_url: null,
        slug: 'krillion',
        game_name: 'Krillion',
        puzzle_number: 12,
      },
      {
        notification_id: 3,
        kind: 'like',
        score_id: 9,
        friendship_id: null,
        friendship_status: null,
        read_at: null,
        created_at: '2026-12-01T10:00:00.000Z',
        actor_id: 6,
        handle: 'dot',
        display_name: 'Dot',
        portrait_url: null,
        slug: 'krillion',
        game_name: 'Krillion',
        puzzle_number: 12,
      },
      {
        notification_id: 2,
        kind: 'comment',
        score_id: 9,
        friendship_id: null,
        friendship_status: null,
        read_at: null,
        created_at: '2026-12-01T09:00:00.000Z',
        actor_id: 5,
        handle: 'eli',
        display_name: 'Eli',
        portrait_url: null,
        slug: 'krillion',
        game_name: 'Krillion',
        puzzle_number: 12,
      },
    ];
    query.mockResolvedValueOnce({ rows });
    const listed = await notificationService.list(4);
    expect(listed.notifications).toHaveLength(2);
    expect(listed.notifications[0]).toMatchObject({
      kind: 'like',
      score_id: 9,
      actors: [{ handle: 'bea' }, { handle: 'cam' }],
      others_count: 1,
    });
    expect(listed.notifications[1].kind).toBe('comment');
    expect(notificationService.unreadGroups(rows)).toBe(2);
  });

  test('notifies other admins about a game request', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ user_id: 4, handle: 'ada', display_name: 'Ada' }] })
      .mockResolvedValueOnce({ rows: [{ user_id: 4 }, { user_id: 1 }] })
      .mockResolvedValueOnce({ rows: [{ notifications: true }] })
      .mockResolvedValueOnce({ rows: [{ notification_id: 9 }] });
    const saved = await notificationService.notifyStaff({ actorId: 4, kind: 'game_request' });
    expect(saved).toEqual({ notified: 1 });
    expect(query).toHaveBeenCalledWith(userQueries.findById, [4]);
    expect(query).toHaveBeenCalledWith(userQueries.listAdminIds);
    expect(query).toHaveBeenCalledWith(
      notificationQueries.insertNotification,
      [1, 4, 'game_request', null, null, null, null]
    );
    expect(pushService.notifyAdminRequest).toHaveBeenCalledWith({
      adminIds: [1],
      actor: expect.objectContaining({ handle: 'ada' }),
      kind: 'game_request',
    });
  });

  test('notifies the filer about an admin reply', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ notifications: true }] })
      .mockResolvedValueOnce({ rows: [{ notification_id: 11 }] })
      .mockResolvedValueOnce({ rows: [{ user_id: 1, handle: 'will', display_name: 'Will' }] });
    const saved = await notificationService.notifyReply({
      userId: 4,
      actorId: 1,
      kind: 'bug_report_reply',
      body: 'Size It Up is fixed.',
    });
    expect(saved.notification_id).toBe(11);
    expect(query).toHaveBeenCalledWith(
      notificationQueries.insertNotification,
      [4, 1, 'bug_report_reply', null, null, null, 'Size It Up is fixed.']
    );
    expect(pushService.notifyRequestReply).toHaveBeenCalledWith({
      userId: 4,
      actor: expect.objectContaining({ handle: 'will' }),
      kind: 'bug_report_reply',
      body: 'Size It Up is fixed.',
    });
  });
});
