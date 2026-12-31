import { fileGuestScore } from '../helpers/guestCache';
import { mergeGuestIntoBoard, mergeGuestIntoGlance } from '../helpers/guestBoard';

const preview = {
  game: {
    slug: 'krillion',
    name: 'Krillion',
    rank_basis: 'score',
    sort_direction: 'higher',
  },
  puzzle_number: 74,
  score: 420,
  guesses: null,
  solved: true,
  played_on: '2026-12-01',
  snippet: '🦐',
};

const boardPayload = {
  games: [{ slug: 'krillion', name: 'Krillion', rank_basis: 'score' }],
  standings: [{ slug: 'krillion', daily_rank: null, weekly_rank: null, all_time_rank: null }],
  board: {
    slug: 'krillion',
    name: 'Krillion',
    rank_basis: 'score',
    daily_entries: [
      {
        user_id: 8,
        score_id: 2,
        handle: 'bea',
        display_name: 'Bea',
        rank: 1,
        score: 400,
        mine: false,
        played_on: '2026-12-01',
        snippet: '',
        layout: 'score',
      },
    ],
    weekly_scores: [],
    weekly_leaderboard: [],
    all_time_scores: [],
    all_time_leaderboard: [],
  },
};

describe('guestBoard', () => {
  test('merges a guest score onto the today board as mine without a public post id', () => {
    fileGuestScore('Krillion #74\n420', preview, new Date('2026-12-01T15:00:00Z'));
    const next = mergeGuestIntoBoard(boardPayload, new Date('2026-12-01T15:00:00Z'));
    const mine = next.board.daily_entries.find((entry) => entry.mine);
    expect(mine).toMatchObject({
      display_name: 'Guest',
      local: true,
      score: 420,
      rank: 1,
    });
    expect(mine.score_id).toEqual(expect.stringMatching(/^local-/));
    expect(next.board.daily_entries.find((entry) => entry.handle === 'bea').rank).toBe(2);
    expect(next.standings[0].daily_rank).toBe(1);
  });

  test('leaves a signed-in payload alone when there is no guest cache to merge in tests that clear after', () => {
    const untouched = mergeGuestIntoBoard(boardPayload, new Date('2026-12-01T15:00:00Z'));
    expect(untouched.board.daily_entries).toHaveLength(1);
    expect(untouched.board.daily_entries[0].mine).toBe(false);
  });

  test('puts a guest You row on the glance and clears the public post id', () => {
    fileGuestScore('Krillion #74\n420', preview, new Date('2026-12-01T15:00:00Z'));
    const rows = mergeGuestIntoGlance([
      {
        slug: 'krillion',
        name: 'Krillion',
        rank_basis: 'score',
        players: { today: 1, week: 1, all: 1 },
        global_rank: { today: null, week: null, all: null },
        global: {
          ranks: { today: null, week: null, all: null },
          players: { today: 1, week: 1, all: 1 },
          leaders: {
            today: [{
              user_id: 8,
              score_id: 2,
              handle: 'bea',
              display_name: 'Bea',
              rank: 1,
              score: 400,
              mine: false,
              layout: 'score',
              snippet: '',
            }],
            week: [],
            all: [],
          },
          mine: { today: null, week: null, all: null },
        },
      },
    ], new Date('2026-12-01T15:00:00Z'));
    const row = rows[0];
    expect(row.global.mine.today).toMatchObject({
      display_name: 'Guest',
      local: true,
      mine: true,
      rank: 1,
      score: 420,
      score_id: null,
    });
    expect(row.global.leaders.today[0]).toMatchObject({
      display_name: 'Guest',
      mine: true,
      local: true,
      score_id: null,
    });
    expect(row.global.players.today).toBe(2);
  });

  test('ranks a guest Travle miss after a solve on the glance even when sort_direction is missing', () => {
    fileGuestScore(
      '#travle #1478 (2 away)\n🟥🟧🟧🟧🟩🟧🟧\nhttps://travle.earth',
      {
        game: {
          slug: 'travle',
          name: 'Travle',
          rank_basis: 'score',
          sort_direction: 'lower',
        },
        puzzle_number: 1478,
        score: null,
        guesses: null,
        solved: false,
        played_on: '2026-12-31',
        snippet: '🟥🟧🟧🟧🟩🟧🟧',
      },
      new Date('2026-12-31T15:00:00Z')
    );
    const rows = mergeGuestIntoGlance([
      {
        slug: 'travle',
        name: 'Travle',
        rank_basis: 'score',
        players: { today: 1, week: 1, all: 1 },
        global_rank: { today: null, week: null, all: null },
        global: {
          ranks: { today: null, week: null, all: null },
          players: { today: 1, week: 1, all: 1 },
          leaders: {
            today: [{
              user_id: 7,
              score_id: 2808,
              handle: 'rangerw',
              display_name: 'Ranger Wilson',
              rank: 1,
              score: 1,
              solved: true,
              mine: false,
              layout: 'score',
              snippet: '',
            }],
            week: [],
            all: [],
          },
          mine: { today: null, week: null, all: null },
        },
      },
    ], new Date('2026-12-31T15:00:00Z'));
    const row = rows[0];
    expect(row.global.leaders.today.map((entry) => entry.display_name)).toEqual([
      'Ranger Wilson',
      'Guest',
    ]);
    expect(row.global.mine.today).toMatchObject({
      display_name: 'Guest',
      mine: true,
      rank: 2,
      score: null,
      solved: false,
    });
  });
});
