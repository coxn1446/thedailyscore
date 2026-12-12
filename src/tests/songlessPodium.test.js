const { songless } = require('../../server/parsers');
const { buildStandings, rowsForBoard } = require('../../server/services/scoreService');

const lists = (...pairs) => pairs.map(([category, score]) => ({ category, score, solved: true }));

const row = (scoreId, userId, genres) => ({
  group_id: 0,
  slug: 'songless',
  name: 'Songless',
  sort_direction: 'lower',
  rank_basis: 'score',
  user_id: userId,
  score_id: scoreId,
  handle: `reader${userId}`,
  display_name: `Reader ${userId}`,
  logged_today: true,
  logged_this_week: true,
  played_on: '2026-12-11',
  solved: true,
  score: genres[0]?.score ?? 16,
  genres,
});

const places = (genresByUser) => {
  const rows = rowsForBoard(genresByUser.map((genres, index) => row(index + 1, index + 1, genres)));
  return buildStandings(rows, null, null).standings(0)[0].leaders_today.map((entry) => ({
    user_id: entry.user_id,
    score: entry.score,
    rank: entry.rank,
    songless_total: entry.songless_total,
  }));
};

describe('Songless podium', () => {
  test('maps each clip, a give-up, and a missing list onto the point weights', () => {
    expect(songless.pointsFor(0.1)).toBe(1);
    expect(songless.pointsFor(0.5)).toBe(2);
    expect(songless.pointsFor(2)).toBe(3);
    expect(songless.pointsFor(8)).toBe(5);
    expect(songless.pointsFor(15)).toBe(7);
    expect(songless.pointsFor(16)).toBe(13);
    expect(songless.pointsFor(4)).toBe(13);
    expect(songless.tally(lists(
      ['top-hits', 0.1],
      ['pop', 0.1],
      ['rock', 0.1],
      ['hip-hop', 0.1],
      ['edm', 0.1],
    ))).toEqual({ points: 5, filed: 5 });
    expect(songless.tally(lists(['top-hits', 0.1]))).toEqual({ points: 81, filed: 1 });
    expect(songless.tally(lists(
      ['top-hits', 16],
      ['pop', 16],
      ['rock', 16],
      ['hip-hop', 16],
      ['edm', 16],
    ))).toEqual({ points: 65, filed: 5 });
  });

  test('ranks the day by the point total, then lists filed, then the earlier score', () => {
    const fullTie = lists(
      ['top-hits', 0.1],
      ['pop', 0.5],
      ['rock', 2],
      ['hip-hop', 8],
      ['edm', 16],
    );
    const partialTie = lists(
      ['top-hits', 0.1],
      ['pop', 0.1],
      ['rock', 0.1],
      ['hip-hop', 0.1],
    );
    const leaders = places([
      lists(['pop', 0.1]),
      lists(
        ['top-hits', 16],
        ['pop', 16],
        ['rock', 16],
        ['hip-hop', 16],
        ['edm', 16],
      ),
      partialTie,
      fullTie,
      lists(
        ['top-hits', 0.1],
        ['pop', 0.1],
        ['rock', 0.1],
        ['hip-hop', 0.1],
        ['edm', 0.1],
      ),
    ]);

    expect(leaders.map((entry) => entry.user_id)).toEqual([5, 4, 3]);
    expect(leaders.map((entry) => entry.score)).toEqual([5, 24, 24]);
    expect(leaders.every((entry) => entry.songless_total)).toBe(true);
    expect(leaders[1].rank).toBe(2);
    expect(leaders[2].rank).toBe(3);
  });

  test('keeps a genre board on seconds', () => {
    const rows = rowsForBoard([
      row(1, 1, lists(['pop', 8], ['top-hits', 0.1])),
      row(2, 2, lists(['pop', 0.5])),
    ], 'none', 'pop');
    const leaders = buildStandings(rows, null, null).standings(0)[0].leaders_today;
    expect(leaders.map((entry) => entry.user_id)).toEqual([2, 1]);
    expect(leaders.map((entry) => entry.score)).toEqual([0.5, 8]);
    expect(leaders.every((entry) => entry.songless_total)).toBe(false);
  });
});
