jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
  withTransaction: jest.fn(),
}));

jest.mock('../../server/services/pushDelivery', () => ({
  deliver: jest.fn(async () => ({ sent: 1, stale: [] })),
}));

jest.mock('../../server/socket', () => ({
  hasActiveSocket: jest.fn(() => false),
  joinSockets: jest.fn(),
  emitToRoom: jest.fn(),
  leaveGroupRoom: jest.fn(),
}));

const { query } = require('../../server/db');
const { deliver } = require('../../server/services/pushDelivery');
const { hasActiveSocket } = require('../../server/socket');
const scoreQueries = require('../../server/queries/scoreQueries');
const pushQueries = require('../../server/queries/pushQueries');
const pushService = require('../../server/services/pushService');

const game = {
  slug: 'krillion',
  name: 'Krillion',
  sort_direction: 'higher',
  rank_basis: 'score',
  board: 'daily',
  min_entries: null,
};

const wordle = {
  slug: 'wordle',
  name: 'Wordle',
  sort_direction: 'lower',
  rank_basis: 'guesses',
  board: 'weekly',
  min_entries: 4,
};

const row = (overrides) => ({
  group_id: 10,
  solved: true,
  logged_today: true,
  logged_this_week: true,
  snippet: 'CRANE',
  guesses: null,
  score: 100,
  handle: 'ada',
  display_name: 'Ada',
  ...game,
  ...overrides,
});

const members = [
  { user_id: 4, handle: 'ada', display_name: 'Ada', alert_crown: true, alert_new_member: false, alert_messages: true, alert_scores: true, group_name: 'Sunday desk' },
  { user_id: 8, handle: 'bea', display_name: 'Bea', alert_crown: true, alert_new_member: true, alert_messages: true, alert_scores: true, group_name: 'Sunday desk' },
  { user_id: 9, handle: 'cy', display_name: 'Cy', alert_crown: false, alert_new_member: false, alert_messages: false, alert_scores: false, group_name: 'Sunday desk' },
];

const tokens = [
  { user_id: 4, fcm_token: 'ada-token' },
  { user_id: 8, fcm_token: 'bea-token' },
  { user_id: 9, fcm_token: 'cy-token' },
];

const alertPrefs = (ids) => ({
  rows: (ids || []).map(Number).map((user_id) => ({
    user_id,
    notifications: true,
    remind_daily: true,
    alert_crown: true,
    alert_likes: true,
    alert_comments: true,
    alert_mentions: true,
    alert_friends: true,
    alert_top_story: true,
  })),
});

const install = (weekRows, alertRows = members) => {
  query.mockImplementation(async (sql, params) => {
    if (sql === scoreQueries.listWeekRows) return { rows: weekRows };
    if (sql === pushQueries.listMemberAlerts) return { rows: alertRows };
    if (sql === pushQueries.listTokensForUsers) {
      const ids = params[0].map(Number);
      return { rows: tokens.filter((token) => ids.includes(token.user_id)) };
    }
    if (sql === pushQueries.listAlertPrefs) {
      const ids = (params[0] || []).map(Number);
      return {
        rows: ids.map((user_id) => ({
          user_id,
          notifications: true,
          remind_daily: true,
          alert_crown: true,
          alert_likes: true,
          alert_comments: true,
          alert_mentions: true,
          alert_friends: true,
          alert_top_story: true,
        })),
      };
    }
    if (sql === pushQueries.listReminderCandidates) return { rows: params || [] };
    throw new Error(`unexpected sql ${String(sql).slice(0, 40)}`);
  });
};

describe('pushService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    hasActiveSocket.mockReturnValue(false);
  });

  test('crowns only alert_crown members and skips the poster', async () => {
    install([
      row({ score_id: 1, user_id: 8, score: 80, display_name: 'Bea', handle: 'bea' }),
      row({ score_id: 2, user_id: 4, score: 200 }),
    ]);
    await pushService.notifyCrown({ userId: 4, scoreId: 2, groups: [{ group_id: 10, name: 'Sunday desk' }] });
    expect(deliver).toHaveBeenCalledTimes(1);
    const [sentTokens, message] = deliver.mock.calls[0];
    expect(sentTokens).toEqual(['bea-token']);
    expect(message.body).toBe('Ada took 1st in Krillion.');
    expect(message.body).not.toContain('CRANE');
    expect(message.title).toBe('Sunday desk');
  });

  test('does not crown when the poster already held 1st or the toggle is off', async () => {
    install([
      row({ score_id: 1, user_id: 4, score: 300 }),
      row({ score_id: 2, user_id: 4, score: 120 }),
    ]);
    await pushService.notifyCrown({ userId: 4, scoreId: 2, groups: [{ group_id: 10 }] });
    expect(deliver).not.toHaveBeenCalled();

    install(
      [row({ score_id: 3, user_id: 4, score: 500 })],
      members.map((member) => ({ ...member, alert_crown: false }))
    );
    await pushService.notifyCrown({ userId: 4, scoreId: 3, groups: [{ group_id: 10 }] });
    expect(deliver).not.toHaveBeenCalled();
  });

  test('crowns a Wordle that takes the weighted weekly lead, not a one-off over a steady week', async () => {
    install([
      row({ ...wordle, score_id: 1, user_id: 4, score: null, guesses: 4, logged_today: true }),
      row({ score_id: 90, user_id: 8, score: 9999, display_name: 'Bea', handle: 'bea' }),
    ]);
    await pushService.notifyCrown({ userId: 4, scoreId: 1, groups: [{ group_id: 10 }] });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][1].body).toBe('Ada took 1st in Wordle.');
    expect(deliver.mock.calls[0][1].body).not.toContain('CRANE');

    deliver.mockClear();
    const steady = [3, 3, 3, 3].map((guesses, index) => row({
      ...wordle,
      score_id: index + 1,
      user_id: 8,
      score: null,
      guesses,
      display_name: 'Bea',
      handle: 'bea',
      logged_today: false,
    }));
    install([
      ...steady,
      row({ ...wordle, score_id: 20, user_id: 4, score: null, guesses: 2, logged_today: true }),
    ]);
    await pushService.notifyCrown({ userId: 4, scoreId: 20, groups: [{ group_id: 10 }] });
    expect(deliver).not.toHaveBeenCalled();
  });

  test('new-member push respects alert_new_member and skips the actor', async () => {
    install([]);
    await pushService.notifyNewMember({ groupId: 10, subjectUserId: 4, actorUserId: 9 });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0]).toEqual(['bea-token']);
    expect(deliver.mock.calls[0][1].body).toBe('Ada joined.');

    deliver.mockClear();
    await pushService.notifyNewMember({ groupId: 10, subjectUserId: 4, actorUserId: 8 });
    expect(deliver).not.toHaveBeenCalled();
  });

  test('parlor push goes to other members with message alerts on', async () => {
    hasActiveSocket.mockReturnValue(true);
    install([]);
    await pushService.notifyParlor({
      groupId: 10,
      authorUserId: 4,
      authorName: 'Ada',
      gameId: 2,
    });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0]).toEqual(['bea-token']);
    expect(deliver.mock.calls[0][1].body).toBe('Ada messaged Sunday desk.');
  });

  test('reaction push goes to the author when messages alerts are on and they have no socket', async () => {
    hasActiveSocket.mockImplementation((userId) => Number(userId) === 8);
    install([]);
    await pushService.notifyReaction({
      groupId: 10,
      actorUserId: 4,
      actorName: 'Ada',
      authorUserId: 8,
    });
    expect(deliver).not.toHaveBeenCalled();

    hasActiveSocket.mockReturnValue(false);
    await pushService.notifyReaction({
      groupId: 10,
      actorUserId: 4,
      actorName: 'Ada',
      authorUserId: 8,
    });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0]).toEqual(['bea-token']);
    expect(deliver.mock.calls[0][1].body).toBe('Ada reacted to your message.');

    deliver.mockClear();
    await pushService.notifyReaction({
      groupId: 10,
      actorUserId: 4,
      actorName: 'Ada',
      authorUserId: 4,
    });
    await pushService.notifyReaction({
      groupId: 10,
      actorUserId: 8,
      actorName: 'Bea',
      authorUserId: 9,
    });
    expect(deliver).not.toHaveBeenCalled();
  });

  test('score push uses the group score toggle and skips the poster', async () => {
    install([]);
    await pushService.notifyScore({
      userId: 4,
      gameName: 'Krillion',
      groups: [{ group_id: 10, name: 'Sunday desk' }],
    });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0]).toEqual(['bea-token']);
    expect(deliver.mock.calls[0][1].body).toBe('Ada posted their Krillion score to Sunday desk.');
  });

  test('reminder query skips scored readers and the toggle, and the 8pm hour selects the rest', async () => {
    expect(pushQueries.listReminderCandidates).toMatch(/remind_daily = TRUE/);
    expect(pushQueries.listReminderCandidates).toMatch(/NOT EXISTS/);
    expect(pushQueries.listReminderCandidates).toMatch(/s\.created_at AT TIME ZONE u\.timezone/);

    const now = new Date('2026-09-28T00:30:00.000Z');
    query.mockImplementation(async (sql, params) => {
      if (sql === pushQueries.listReminderCandidates) {
        return {
          rows: [
            { user_id: 4, display_name: 'Ada', handle: 'ada', timezone: 'America/New_York' },
            { user_id: 8, display_name: 'Bea', handle: 'bea', timezone: 'UTC' },
          ],
        };
      }
      if (sql === pushQueries.listTokensForUsers) {
        return { rows: tokens.filter((token) => params[0].map(Number).includes(token.user_id)) };
      }
      if (sql === pushQueries.listAlertPrefs) return alertPrefs(params[0]);
      throw new Error('unexpected sql');
    });
    const result = await pushService.sendReminders(now);
    expect(result.reminded).toBe(1);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0]).toEqual(['ada-token']);
    expect(deliver.mock.calls[0][1].body).toBe("File today's score.");
    expect(deliver.mock.calls[0][1].data).toEqual({ type: 'reminder', path: '/notifications' });
  });

  test('notifies the author of a like and a comment, and skips a self action', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === pushQueries.listTokensForUsers) {
        return { rows: tokens.filter((token) => params[0].map(Number).includes(token.user_id)) };
      }
      if (sql === pushQueries.listAlertPrefs) return alertPrefs(params[0]);
      throw new Error('unexpected sql');
    });
    await pushService.notifyLike({
      authorId: 4,
      scoreId: 9,
      actor: { user_id: 8, display_name: 'Bea', handle: 'bea' },
      gameName: 'Redactle',
      puzzleNumber: 1446,
    });
    expect(deliver).toHaveBeenCalledWith(
      ['ada-token'],
      expect.objectContaining({
        body: 'Bea liked your Redactle #1446.',
        data: { type: 'like', score_id: '9', path: '/post/9' },
      })
    );
    await pushService.notifyComment({
      authorId: 8,
      scoreId: 9,
      actor: { user_id: 4, display_name: '', handle: 'ada' },
      gameName: 'Krillion',
      puzzleNumber: 74,
    });
    expect(deliver.mock.calls[1][1].body).toBe('ada commented on your Krillion #74.');
    expect(deliver.mock.calls[1][1].data).toEqual({ type: 'comment', score_id: '9', path: '/post/9' });
    deliver.mockClear();
    await pushService.notifyLike({ authorId: 4, scoreId: 9, actor: { user_id: 4, display_name: 'Ada' } });
    await pushService.notifyComment({ authorId: 4, scoreId: 9, actor: { user_id: 4, display_name: 'Ada' } });
    expect(deliver).not.toHaveBeenCalled();
    await pushService.notifyMention({
      userId: 8,
      scoreId: 9,
      actor: { user_id: 4, display_name: 'Ada', handle: 'ada' },
      gameName: 'Krillion',
      puzzleNumber: 74,
    });
    expect(deliver).toHaveBeenCalledWith(
      ['bea-token'],
      expect.objectContaining({
        body: 'Ada mentioned you on Krillion #74.',
        data: { type: 'mention', score_id: '9', path: '/post/9' },
      })
    );
  });

  test('names the handle on a friend request and an accept', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === pushQueries.listTokensForUsers) {
        return { rows: tokens.filter((token) => params[0].map(Number).includes(token.user_id)) };
      }
      if (sql === pushQueries.listAlertPrefs) return alertPrefs(params[0]);
      throw new Error('unexpected sql');
    });
    await pushService.notifyFriendRequest({ addresseeId: 8, actor: { display_name: 'Ada', handle: 'ada' } });
    expect(deliver.mock.calls[0][1].body).toBe('Ada sent a friend request.');
    await pushService.notifyFriendAccept({ requesterId: 4, actor: { display_name: 'Bea', handle: 'bea' } });
    expect(deliver.mock.calls[1][1].body).toBe('Bea accepted your friend request.');
    expect(deliver.mock.calls[0][1].data).toEqual({ type: 'friend', path: '/notifications' });
    expect(deliver.mock.calls[1][1].data).toEqual({ type: 'friend', path: '/notifications' });
  });

  test('sends an admin request to the admin desk', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === pushQueries.listTokensForUsers) {
        return { rows: tokens.filter((token) => params[0].map(Number).includes(token.user_id)) };
      }
      if (sql === pushQueries.listAlertPrefs) return alertPrefs(params[0]);
      throw new Error('unexpected sql');
    });
    await pushService.notifyAdminRequest({
      adminIds: [4],
      actor: { display_name: 'Ada', handle: 'ada' },
      kind: 'game_request',
    });
    expect(deliver).toHaveBeenCalledWith(
      ['ada-token'],
      expect.objectContaining({
        body: 'Ada requested a game.',
        data: { type: 'game_request', path: '/admin' },
      })
    );
  });

  test('opens a score Top Story on the post and a persistent Top Story on Home', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === pushQueries.listTokensForUsers) {
        return { rows: tokens.filter((token) => params[0].map(Number).includes(token.user_id)) };
      }
      if (sql === pushQueries.listAlertPrefs) return alertPrefs(params[0]);
      throw new Error('unexpected sql');
    });
    await pushService.notifyTopStory({
      userIds: [4],
      headline: 'Ada just broke their all-time Krillion record',
      scoreId: 11,
    });
    expect(deliver).toHaveBeenCalledWith(
      ['ada-token'],
      expect.objectContaining({
        body: 'Ada just broke their all-time Krillion record',
        data: { type: 'top_story', score_id: '11', path: '/post/11' },
      })
    );
    deliver.mockClear();
    await pushService.notifyTopStory({
      userIds: [4],
      headline: 'Daily Score Update: December 31, 2026',
    });
    expect(deliver).toHaveBeenCalledWith(
      ['ada-token'],
      expect.objectContaining({
        data: { type: 'top_story', path: '/' },
      })
    );
  });

  test('sends a request reply to Notifications', async () => {
    query.mockImplementation(async (sql, params) => {
      if (sql === pushQueries.listTokensForUsers) {
        return { rows: tokens.filter((token) => params[0].map(Number).includes(token.user_id)) };
      }
      if (sql === pushQueries.listAlertPrefs) return alertPrefs(params[0]);
      throw new Error('unexpected sql');
    });
    await pushService.notifyRequestReply({
      userId: 4,
      actor: { display_name: 'Will', handle: 'will' },
      kind: 'bug_report_reply',
      body: 'Size It Up is fixed.',
    });
    expect(deliver).toHaveBeenCalledWith(
      ['ada-token'],
      expect.objectContaining({
        body: 'Will replied to your bug report. Size It Up is fixed.',
        data: { type: 'bug_report_reply', path: '/notifications' },
      })
    );
  });
});
