jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

jest.mock('../../server/services/friendService', () => ({
  acceptedIds: jest.fn(async () => []),
}));

jest.mock('../../server/services/scoreService', () => ({
  globalBoard: jest.fn(),
  glancePack: jest.fn(),
}));

const { query } = require('../../server/db');
const groupQueries = require('../../server/queries/groupQueries');
const profileQueries = require('../../server/queries/profileQueries');
const scoreService = require('../../server/services/scoreService');
const boardService = require('../../server/services/boardService');

const games = [
  {
    game_id: 2,
    slug: 'krillion',
    name: 'Krillion',
    sort_direction: 'higher',
    rank_basis: 'score',
    board: 'daily',
    min_entries: null,
    guess_cap: null,
    sort_order: 1,
  },
  {
    game_id: 4,
    slug: 'wordle',
    name: 'Wordle',
    sort_direction: 'lower',
    rank_basis: 'guesses',
    board: 'weekly',
    min_entries: 4,
    guess_cap: 6,
    sort_order: 2,
  },
];

const standing = (slug) => ({
  slug,
  daily_rank: 1,
  weekly_rank: null,
  all_time_rank: null,
  players_today: 4,
  players_week: 4,
  players_all: 4,
  leaders_today: [],
  leaders_week: [],
  leaders_all: [],
  mine_today: null,
  mine_week: null,
  mine_all: null,
});

describe('boardService', () => {
  beforeEach(() => {
    query.mockImplementation(async (sql) => {
      if (sql === groupQueries.listGames) return { rows: games };
      if (sql === profileQueries.listUserGames) {
        return { rows: [{ slug: 'wordle', enabled: false, sort_order: 2 }] };
      }
      if (sql === groupQueries.gamePopularity) {
        return {
          rows: [
            { slug: 'krillion', players: 2, plays: 4 },
            { slug: 'wordle', players: 9, plays: 20 },
          ],
        };
      }
      throw new Error(`unexpected sql: ${String(sql).slice(0, 40)}`);
    });
    scoreService.globalBoard.mockResolvedValue({
      standings: () => [standing('krillion'), standing('wordle')],
      board: (_groupId, game) => ({ slug: game.slug, enabled: game.enabled, entries: [{ rank: 1 }] }),
    });
    scoreService.glancePack.mockResolvedValue({
      main: { standings: () => [standing('krillion'), standing('wordle')] },
      songlessBoards: {},
    });
  });

  test('orders an uncustomized board by popularity', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === groupQueries.listGames) return { rows: games };
      if (sql === profileQueries.listUserGames) return { rows: [] };
      if (sql === groupQueries.gamePopularity) {
        return {
          rows: [
            { slug: 'krillion', players: 2, plays: 4 },
            { slug: 'wordle', players: 9, plays: 20 },
          ],
        };
      }
      throw new Error(`unexpected sql: ${String(sql).slice(0, 40)}`);
    });
    const board = await boardService.board({ user_id: 4, timezone: 'UTC' }, { game: 'wordle' });
    expect(board.games.map((game) => game.slug)).toEqual(['wordle', 'krillion']);
  });

  test('drops a turned-off game from the leaderboard', async () => {
    const user = { user_id: 4, timezone: 'UTC' };
    const overview = await boardService.board(user, {});
    expect(overview.games.map((game) => game.slug)).toEqual(['krillion']);
    expect(overview.standings.map((row) => row.slug)).toEqual(['krillion']);
    expect(overview.board).toBeNull();

    const glance = await boardService.glance(user);
    expect(glance.rows.find((row) => row.slug === 'wordle').enabled).toBe(false);
    expect(glance.rows.find((row) => row.slug === 'krillion').enabled).toBe(true);
    expect(glance.popularity.find((row) => row.slug === 'wordle').plays).toBe(20);
  });

  test('opens a turned-off game from its board route', async () => {
    const user = { user_id: 4, timezone: 'UTC' };
    const board = await boardService.board(user, { game: 'wordle' });
    expect(board.games.map((game) => game.slug)).toEqual(['krillion', 'wordle']);
    expect(board.standings.map((row) => row.slug)).toEqual(['krillion', 'wordle']);
    expect(board.board).toEqual(expect.objectContaining({ slug: 'wordle', enabled: false }));
  });

  test('leaves an inactive game off the board', async () => {
    const user = { user_id: 4, timezone: 'UTC' };
    const board = await boardService.board(user, { game: 'factoroid' });
    expect(board.games.map((game) => game.slug)).toEqual(['krillion']);
    expect(board.board).toBeNull();
  });

  test('pages all-time scores and the leaderboard by 100', async () => {
    const scores = Array.from({ length: 120 }, (_, index) => ({ rank: index + 1, user_id: index + 1 }));
    const leaders = Array.from({ length: 105 }, (_, index) => ({ rank: index + 1, user_id: index + 1 }));
    scoreService.globalBoard.mockResolvedValue({
      standings: () => [standing('krillion')],
      board: () => ({
        slug: 'krillion',
        all_time_rank: 101,
        all_time_scores: scores,
        all_time_leaderboard: leaders,
        all_time_entries: scores,
      }),
    });
    const first = await boardService.board({ user_id: 4, timezone: 'UTC' }, { game: 'krillion' });
    expect(first.board.all_time_scores).toHaveLength(100);
    expect(first.board.all_time_leaderboard).toHaveLength(100);
    expect(first.board.all_time_rank).toBe(101);
    expect(first.has_more).toBe(true);
    expect(first.all_time_offset).toBe(0);

    const second = await boardService.board({ user_id: 4, timezone: 'UTC' }, { game: 'krillion', offset: 100 });
    expect(second.board.all_time_scores).toHaveLength(20);
    expect(second.board.all_time_leaderboard).toHaveLength(5);
    expect(second.has_more).toBe(false);
    expect(second.all_time_offset).toBe(100);
  });
});
