jest.mock('../../server/db', () => ({
  isDbHealthy: () => true,
  query: jest.fn(),
}));

jest.mock('../../server/services/friendService', () => ({
  acceptedIds: jest.fn(async () => [8]),
}));

const { query } = require('../../server/db');
const streakQueries = require('../../server/queries/streakQueries');
const groupQueries = require('../../server/queries/groupQueries');
const profileQueries = require('../../server/queries/profileQueries');
const streakService = require('../../server/services/streakService');

const filed = (extra = {}) => ({
  user_id: 4,
  handle: 'ada',
  display_name: 'Ada',
  portrait_url: null,
  timezone: 'UTC',
  slug: 'krillion',
  game_name: 'Krillion',
  filed_on: '2026-12-29',
  ...extra,
});

describe('streakService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-29T18:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('counts consecutive filing days as the active streak', () => {
    const streaks = streakService.listStreaks([
      filed({ filed_on: '2026-12-27' }),
      filed({ filed_on: '2026-12-28' }),
      filed({ filed_on: '2026-12-29' }),
    ]);

    expect(streaks).toHaveLength(1);
    expect(streaks[0].user.handle).toBe('ada');
    expect(streaks[0].game.slug).toBe('krillion');
    expect(streaks[0].days).toBe(3);
  });

  test('keeps yesterday’s streak when that reader has not filed today', () => {
    const streaks = streakService.listStreaks([
      filed({ filed_on: '2026-12-27' }),
      filed({ filed_on: '2026-12-28' }),
    ]);

    expect(streaks[0].days).toBe(2);
  });

  test('drops a streak after a missed day', () => {
    const streaks = streakService.listStreaks([
      filed({ filed_on: '2026-12-26' }),
      filed({ filed_on: '2026-12-27' }),
    ]);

    expect(streaks).toEqual([]);
  });

  test('hides a one-day filing from the list', () => {
    const streaks = streakService.listStreaks([
      filed({ filed_on: '2026-12-29' }),
    ]);

    expect(streaks).toEqual([]);
  });

  test('keeps one reader’s games as separate streaks and ranks the longest first', () => {
    const streaks = streakService.listStreaks([
      filed({ filed_on: '2026-12-28' }),
      filed({ filed_on: '2026-12-29' }),
      filed({ slug: 'wordle', game_name: 'Wordle', filed_on: '2026-12-26' }),
      filed({ slug: 'wordle', game_name: 'Wordle', filed_on: '2026-12-27' }),
      filed({ slug: 'wordle', game_name: 'Wordle', filed_on: '2026-12-28' }),
      filed({ slug: 'wordle', game_name: 'Wordle', filed_on: '2026-12-29' }),
      filed({
        user_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        filed_on: '2026-12-27',
      }),
      filed({
        user_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        filed_on: '2026-12-28',
      }),
      filed({
        user_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        filed_on: '2026-12-29',
      }),
    ]);

    expect(streaks.map((row) => [row.user.handle, row.game.slug, row.days])).toEqual([
      ['ada', 'wordle', 4],
      ['bea', 'krillion', 3],
      ['ada', 'krillion', 2],
    ]);
  });

  test('lists the ten longest streaks for the current scope and hides games the reader turned off', async () => {
    const rows = [];
    for (let day = 20; day <= 29; day += 1) {
      rows.push(filed({ filed_on: `2026-12-${day}` }));
    }
    rows.push(filed({ slug: 'wordle', game_name: 'Wordle', filed_on: '2026-12-28' }));
    rows.push(filed({ slug: 'wordle', game_name: 'Wordle', filed_on: '2026-12-29' }));

    query.mockImplementation(async (sql) => {
      if (sql === streakQueries.findScope) return { rows: [{ feed_scope: 'everyone' }] };
      if (sql === streakQueries.listFiled) return { rows };
      if (sql === groupQueries.listGames) {
        return {
          rows: [
            { slug: 'krillion', name: 'Krillion', sort_order: 1 },
            { slug: 'wordle', name: 'Wordle', sort_order: 2 },
          ],
        };
      }
      if (sql === profileQueries.listUserGames) {
        return { rows: [{ slug: 'wordle', enabled: false, sort_order: 2 }] };
      }
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await streakService.list({ user_id: 4, timezone: 'UTC' }, { scope: 'global' });
    expect(payload.scope).toBe('everyone');
    expect(payload.streaks.map((row) => row.game.slug)).toEqual(['krillion']);
    expect(payload.streaks[0].days).toBe(10);
  });

  test('keeps the ten longest streaks', async () => {
    const rows = [];
    for (let userId = 1; userId <= 12; userId += 1) {
      const days = 14 - userId;
      for (let offset = 0; offset < days; offset += 1) {
        const day = String(29 - offset).padStart(2, '0');
        rows.push(filed({
          user_id: userId,
          handle: `p${userId}`,
          display_name: `P${userId}`,
          filed_on: `2026-12-${day}`,
        }));
      }
    }

    query.mockImplementation(async (sql) => {
      if (sql === streakQueries.listFiled) return { rows };
      if (sql === groupQueries.listGames) {
        return { rows: [{ slug: 'krillion', name: 'Krillion', sort_order: 1 }] };
      }
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await streakService.list(null, { scope: 'global', tz: 'UTC' });
    expect(payload.streaks).toHaveLength(10);
    expect(payload.streaks[0].days).toBe(13);
    expect(payload.streaks[9].days).toBe(4);
  });

  test('requires a session for friends scope', async () => {
    await expect(streakService.list(null, { scope: 'friends' })).rejects.toMatchObject({
      status: 401,
      message: 'Not authenticated',
    });
  });
});
