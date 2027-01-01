jest.mock('../../server/db', () => ({
  isDbHealthy: () => true,
  query: jest.fn(),
}));

jest.mock('../../server/services/friendService', () => ({
  acceptedIds: jest.fn(async () => [8]),
}));

const { query } = require('../../server/db');
const hillQueries = require('../../server/queries/hillQueries');
const groupQueries = require('../../server/queries/groupQueries');
const profileQueries = require('../../server/queries/profileQueries');
const hillService = require('../../server/services/hillService');

const today = '2026-12-29';

const score = (extra = {}) => ({
  score_id: 11,
  user_id: 4,
  game_id: 2,
  score: 355,
  guesses: null,
  solved: true,
  hints: 0,
  category: '',
  genres: [],
  played_on: today,
  handle: 'ada',
  display_name: 'Ada',
  portrait_url: null,
  slug: 'krillion',
  game_name: 'Krillion',
  rank_basis: 'score',
  sort_direction: 'higher',
  guess_cap: null,
  ...extra,
});

describe('hillService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-29T18:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('counts consecutive unique firsts as the active streak', () => {
    const kings = hillService.listKings([
      score({ score_id: 1, played_on: '2026-12-27', score: 300 }),
      score({ score_id: 2, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: '2026-12-27', score: 200 }),
      score({ score_id: 3, played_on: '2026-12-28', score: 310 }),
      score({ score_id: 4, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: '2026-12-28', score: 210 }),
      score({ score_id: 5, played_on: today, score: 355 }),
      score({ score_id: 6, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: today, score: 220 }),
    ], today);

    expect(kings).toHaveLength(1);
    expect(kings[0].user.handle).toBe('ada');
    expect(kings[0].days).toBe(3);
    expect(kings[0].since).toBe('2026-12-27');
  });

  test('keeps yesterday’s king when today has no scores yet', () => {
    const kings = hillService.listKings([
      score({ score_id: 1, played_on: '2026-12-27', score: 300 }),
      score({ score_id: 2, played_on: '2026-12-28', score: 310 }),
    ], today);

    expect(kings[0].days).toBe(2);
    expect(kings[0].through).toBe('2026-12-28');
  });

  test('drops a game when today is tied for first', () => {
    const kings = hillService.listKings([
      score({ score_id: 1, played_on: '2026-12-28', score: 310 }),
      score({ score_id: 2, played_on: today, score: 200 }),
      score({ score_id: 3, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: today, score: 200 }),
    ], today);

    expect(kings).toEqual([]);
  });

  test('breaks the streak when another reader takes first', () => {
    const kings = hillService.listKings([
      score({ score_id: 1, played_on: '2026-12-28', score: 310 }),
      score({ score_id: 2, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: today, score: 400 }),
      score({ score_id: 3, played_on: today, score: 200 }),
    ], today);

    expect(kings).toEqual([]);
  });

  test('ranks Wordle by fewest guesses', () => {
    const kings = hillService.listKings([
      score({
        score_id: 1,
        slug: 'wordle',
        game_name: 'Wordle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 3,
        played_on: today,
      }),
      score({
        score_id: 2,
        user_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        slug: 'wordle',
        game_name: 'Wordle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 4,
        played_on: today,
      }),
    ], today);

    expect(kings).toEqual([]);
    expect(hillService.rankDay([
      score({
        score_id: 1,
        slug: 'wordle',
        game_name: 'Wordle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 3,
      }),
      score({
        score_id: 2,
        user_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        slug: 'wordle',
        game_name: 'Wordle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 4,
      }),
    ])[0].handle).toBe('ada');
  });

  test('lists kings for the current scope and hides games the reader turned off', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === hillQueries.findScope) return { rows: [{ feed_scope: 'everyone' }] };
      if (sql === hillQueries.listScores) {
        return {
          rows: [
            score({ score_id: 10, played_on: '2026-12-28', score: 300 }),
            score(),
            score({
              score_id: 19,
              slug: 'wordle',
              game_name: 'Wordle',
              game_id: 3,
              rank_basis: 'guesses',
              sort_direction: 'lower',
              guess_cap: 6,
              score: null,
              guesses: 4,
              played_on: '2026-12-28',
            }),
            score({
              score_id: 20,
              slug: 'wordle',
              game_name: 'Wordle',
              game_id: 3,
              rank_basis: 'guesses',
              sort_direction: 'lower',
              guess_cap: 6,
              score: null,
              guesses: 3,
            }),
          ],
        };
      }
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

    const payload = await hillService.list({ user_id: 4, timezone: 'UTC' }, { scope: 'global' });
    expect(payload.scope).toBe('everyone');
    expect(payload.kings.map((row) => row.game.slug)).toEqual(['krillion']);
  });

  test('reports the snapped winning streak when another reader takes first', () => {
    const games = hillService.kingsByGameDay([
      score({ score_id: 1, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: '2026-12-24', score: 300 }),
      score({ score_id: 2, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: '2026-12-25', score: 300 }),
      score({ score_id: 3, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: '2026-12-26', score: 300 }),
      score({ score_id: 4, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: '2026-12-27', score: 300 }),
      score({ score_id: 5, user_id: 8, handle: 'bea', display_name: 'Bea', played_on: '2026-12-28', score: 300 }),
      score({ score_id: 6, played_on: today, score: 350 }),
    ]);
    const snapped = hillService.snappedStreak(games.get('krillion'), today);
    expect(snapped.days).toBe(5);
    expect(snapped.king.handle).toBe('bea');
    expect(snapped.snapped_by.handle).toBe('ada');
  });

  test('hides a one-day reign from the list', () => {
    const kings = hillService.listKings([
      score({ score_id: 1, played_on: today, score: 355 }),
    ], today);
    expect(kings).toEqual([]);
  });

  test('lists the longest streak first', () => {
    const kings = hillService.listKings([
      score({ score_id: 1, played_on: '2026-12-28', score: 300 }),
      score({ score_id: 2, played_on: today, score: 355 }),
      score({
        score_id: 3,
        slug: 'wordle',
        game_name: 'Wordle',
        game_id: 3,
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 3,
        played_on: '2026-12-26',
      }),
      score({
        score_id: 4,
        slug: 'wordle',
        game_name: 'Wordle',
        game_id: 3,
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 3,
        played_on: '2026-12-27',
      }),
      score({
        score_id: 5,
        slug: 'wordle',
        game_name: 'Wordle',
        game_id: 3,
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 3,
        played_on: '2026-12-28',
      }),
      score({
        score_id: 6,
        slug: 'wordle',
        game_name: 'Wordle',
        game_id: 3,
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
        score: null,
        guesses: 3,
        played_on: today,
      }),
    ], today, ['krillion', 'wordle']);

    expect(kings.map((row) => row.game.slug)).toEqual(['wordle', 'krillion']);
    expect(kings.map((row) => row.days)).toEqual([4, 2]);
  });

  test('requires a session for friends scope', async () => {
    await expect(hillService.list(null, { scope: 'friends' })).rejects.toMatchObject({
      status: 401,
      message: 'Not authenticated',
    });
  });
});
