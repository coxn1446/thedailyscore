jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

const { query } = require('../../server/db');
const trophyQueries = require('../../server/queries/trophyQueries');
const trophyService = require('../../server/services/trophyService');

let trophies;
let scores;
let enabledRows = [
  { slug: 'map-tap', enabled: true },
  { slug: 'krillion', enabled: true },
  { slug: 'wordle', enabled: true },
];

const games = {
  1: { slug: 'map-tap', name: 'Map Tap' },
  2: { slug: 'krillion', name: 'Krillion' },
  4: { slug: 'wordle', name: 'Wordle' },
};

const presentRows = (rows) => rows.map((row) => ({
  ...row,
  game_slug: row.game_id ? games[row.game_id]?.slug : null,
  game_name: row.game_id ? games[row.game_id]?.name : null,
}));

const aggregateForUser = (userId) => {
  const mine = trophies.filter((row) => Number(row.user_id) === Number(userId));
  const podium = new Map();
  const other = [];
  for (const row of mine) {
    if (
      String(row.trophy_id).startsWith('podium_')
      || String(row.trophy_id).startsWith('day_games_')
      || row.trophy_id === 'week_streak_7'
    ) {
      const key = `${row.trophy_id}:${row.game_id}`;
      const existing = podium.get(key);
      if (!existing) {
        podium.set(key, {
          ...row,
          award_count: 1,
          awarded_at: row.awarded_at,
          source_score_id: row.source_score_id,
        });
      } else {
        existing.award_count += 1;
        if (String(row.awarded_at) > String(existing.awarded_at)) {
          existing.awarded_at = row.awarded_at;
          existing.source_score_id = row.source_score_id;
        }
      }
    } else {
      other.push(row);
    }
  }
  return presentRows([...podium.values(), ...other])
    .sort((a, b) => String(b.awarded_at).localeCompare(String(a.awarded_at)));
};

const install = () => {
  query.mockImplementation(async (sql, params) => {
    if (sql === trophyQueries.listForUser) {
      return { rows: aggregateForUser(params[0]) };
    }
    if (sql === trophyQueries.listForUsers) {
      const wanted = new Set((params[0] || []).map(Number));
      return {
        rows: [...wanted].flatMap((userId) => (
          aggregateForUser(userId).map((row) => ({ ...row, user_id: userId }))
        )),
      };
    }
    if (sql === trophyQueries.listForScores) {
      const wanted = new Set((params[0] || []).map(Number));
      return {
        rows: presentRows(
          trophies.filter((row) => wanted.has(Number(row.source_score_id)))
        ).map((row) => ({ ...row, source_score_id: Number(row.source_score_id) })),
      };
    }
    if (sql === trophyQueries.listForScore) {
      return {
        rows: presentRows(
          trophies.filter((row) => Number(row.source_score_id) === Number(params[0]))
        ),
      };
    }
    if (sql === trophyQueries.findGameMeta) {
      const game = games[Number(params[0])];
      return { rows: game ? [{ game_id: Number(params[0]), ...game }] : [] };
    }
    if (sql === trophyQueries.insertOneShot || sql === trophyQueries.upsertRepeatable) {
      const [userId, trophyId, scoreId, gameId] = params;
      const existing = trophies.find((row) => (
        row.user_id === userId
        && row.trophy_id === trophyId
        && Number(row.game_id || 0) === Number(gameId || 0)
        && !String(trophyId).startsWith('podium_')
      ));
      if (sql === trophyQueries.insertOneShot && existing) return { rows: [] };
      if (existing) {
        existing.source_score_id = scoreId;
        existing.award_count = (existing.award_count || 1) + 1;
        existing.awarded_at = '2026-12-04T13:00:00.000Z';
        return { rows: [existing] };
      }
      const row = {
        user_id: userId,
        trophy_id: trophyId,
        source_score_id: scoreId,
        awarded_at: '2026-12-04T12:00:00.000Z',
        award_count: 1,
        game_id: gameId,
        played_on: null,
      };
      trophies.push(row);
      return { rows: [row] };
    }
    if (sql === trophyQueries.insertHistorical || sql === trophyQueries.upsertHistorical) {
      const [userId, trophyId, scoreId, awardedAt, gameId] = params;
      const existing = trophies.find((row) => (
        row.user_id === userId
        && row.trophy_id === trophyId
        && Number(row.game_id || 0) === Number(gameId || 0)
        && !String(trophyId).startsWith('podium_')
      ));
      if (sql === trophyQueries.insertHistorical && existing) return { rows: [] };
      if (existing) {
        existing.source_score_id = scoreId;
        existing.awarded_at = awardedAt;
        existing.award_count = (existing.award_count || 1) + 1;
        return { rows: [existing] };
      }
      const row = {
        user_id: userId,
        trophy_id: trophyId,
        source_score_id: scoreId,
        awarded_at: awardedAt,
        award_count: 1,
        game_id: gameId,
        played_on: null,
      };
      trophies.push(row);
      return { rows: [row] };
    }
    if (sql === trophyQueries.listDayPeers) {
      const [gameId, day, category = '', slice = null] = params;
      return {
        rows: scores
          .filter((row) => (
            Number(row.game_id) === Number(gameId)
            && row.played_on === day
            && (row.category || '') === category
            && (slice !== 'used' || Number(row.hints) > 0)
            && (slice !== 'none' || !(Number(row.hints) > 0))
          ))
          .map((row) => ({
            score_id: row.score_id,
            user_id: row.user_id,
            score: row.score,
            guesses: row.guesses,
            solved: row.solved !== false,
            played_on: row.played_on,
            category: row.category || '',
            rank_basis: row.rank_basis || 'score',
            sort_direction: row.sort_direction || 'higher',
            guess_cap: row.guess_cap ?? null,
          })),
      };
    }
    if (sql === trophyQueries.deletePodiumForDay) {
      const [gameId, day, category = '', slice = null] = params;
      trophies = trophies.filter((row) => {
        if (Number(row.game_id) !== Number(gameId) || row.played_on !== day) return true;
        if (!String(row.trophy_id).startsWith('podium_')) return true;
        if (row.source_score_id == null) return false;
        const score = scores.find((item) => Number(item.score_id) === Number(row.source_score_id));
        if (!score || (score.category || '') !== category) return true;
        if (slice === 'used' && !(Number(score.hints) > 0)) return true;
        if (slice === 'none' && Number(score.hints) > 0) return true;
        return false;
      });
      return { rows: [] };
    }
    if (sql === trophyQueries.insertPodiumDay) {
      const [userId, trophyId, scoreId, awardedAt, gameId, day] = params;
      const row = {
        user_id: userId,
        trophy_id: trophyId,
        source_score_id: scoreId,
        awarded_at: awardedAt || '2026-12-04T12:00:00.000Z',
        award_count: 1,
        game_id: gameId,
        played_on: day,
      };
      trophies.push(row);
      return { rows: [row] };
    }
    if (sql === trophyQueries.countScores) {
      return { rows: [{ count: scores.filter((row) => row.user_id === Number(params[0])).length }] };
    }
    if (sql === trophyQueries.countScoresForGame) {
      const [userId, gameId] = params;
      return {
        rows: [{
          count: scores.filter((row) => (
            Number(row.user_id) === Number(userId) && Number(row.game_id) === Number(gameId)
          )).length,
        }],
      };
    }
    if (sql === trophyQueries.countScoresOnLocalDay) {
      const [userId, day] = params;
      const filedOn = (row) => {
        if (row.filed_on) return row.filed_on;
        if (!row.created_at) return row.played_on || '';
        const date = new Date(row.created_at);
        const zone = row.timezone || 'UTC';
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: zone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(date);
        const year = parts.find((part) => part.type === 'year').value;
        const month = parts.find((part) => part.type === 'month').value;
        const dateDay = parts.find((part) => part.type === 'day').value;
        return `${year}-${month}-${dateDay}`;
      };
      return {
        rows: [{
          count: scores.filter((row) => Number(row.user_id) === Number(userId) && filedOn(row) === day).length,
        }],
      };
    }
    if (sql === trophyQueries.listFiledDays) {
      const filedOn = (row) => {
        if (!row.created_at) return row.played_on || '';
        const date = new Date(row.created_at);
        const zone = row.timezone || 'UTC';
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: zone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(date);
        const year = parts.find((part) => part.type === 'year').value;
        const month = parts.find((part) => part.type === 'month').value;
        const dateDay = parts.find((part) => part.type === 'day').value;
        return `${year}-${month}-${dateDay}`;
      };
      const days = [...new Set(
        scores
          .filter((row) => Number(row.user_id) === Number(params[0]))
          .map(filedOn)
          .filter(Boolean)
      )];
      return { rows: days.map((filed_on) => ({ filed_on })) };
    }
    if (sql === trophyQueries.insertWeekStreak) {
      const [userId, scoreId, awardedAt, day] = params;
      const existing = trophies.find((row) => (
        row.user_id === userId
        && row.trophy_id === 'week_streak_7'
        && row.played_on === day
      ));
      if (existing) return { rows: [] };
      const row = {
        user_id: userId,
        trophy_id: 'week_streak_7',
        source_score_id: scoreId,
        awarded_at: awardedAt || '2026-12-06T15:00:00.000Z',
        award_count: 1,
        game_id: null,
        played_on: day,
      };
      trophies.push(row);
      return { rows: [row] };
    }
    if (sql === trophyQueries.insertDayGame) {
      const [userId, trophyId, scoreId, awardedAt, day] = params;
      const existing = trophies.find((row) => (
        row.user_id === userId
        && row.trophy_id === trophyId
        && row.played_on === day
      ));
      if (existing) return { rows: [] };
      const row = {
        user_id: userId,
        trophy_id: trophyId,
        source_score_id: scoreId,
        awarded_at: awardedAt || '2026-12-05T12:00:00.000Z',
        award_count: 1,
        game_id: null,
        played_on: day,
      };
      trophies.push(row);
      return { rows: [row] };
    }
    if (sql === trophyQueries.listPlayedDays) {
      const days = [...new Set(
        scores.filter((row) => row.user_id === Number(params[0])).map((row) => row.played_on)
      )].sort().reverse();
      return { rows: days.map((played_on) => ({ played_on })) };
    }
    if (sql === trophyQueries.listSlugsOnDay) {
      const [userId, day] = params;
      const slugs = [...new Set(
        scores.filter((row) => row.user_id === Number(userId) && row.played_on === day).map((row) => row.slug)
      )];
      return { rows: slugs.map((slug) => ({ slug })) };
    }
    if (sql === trophyQueries.listEnabledSlugs) {
      return { rows: enabledRows };
    }
    if (
      sql === trophyQueries.clearAll
      || sql === trophyQueries.deleteDayGames
      || sql === trophyQueries.deleteVolume
      || sql === trophyQueries.deleteSweep
      || sql === trophyQueries.deleteWeekStreak
    ) {
      if (sql === trophyQueries.deleteDayGames) {
        trophies = trophies.filter((row) => !String(row.trophy_id).startsWith('day_games_') && row.trophy_id !== 'polyglot_5');
      } else if (sql === trophyQueries.deleteWeekStreak) {
        trophies = trophies.filter((row) => row.trophy_id !== 'week_streak_7');
      } else if (sql === trophyQueries.deleteSweep) {
        trophies = trophies.filter((row) => row.trophy_id !== 'daily_sweep');
      } else if (sql === trophyQueries.deleteVolume) {
        trophies = trophies.filter((row) => (
          !String(row.trophy_id).startsWith('filed_') && !String(row.trophy_id).startsWith('game_filed_')
        ));
      } else {
        trophies = [];
      }
      return { rows: [] };
    }
    if (sql === trophyQueries.listBackfillScores) {
      return { rows: scores };
    }
    return { rows: [] };
  });
};

beforeEach(() => {
  trophies = [];
  scores = [];
  enabledRows = [
    { slug: 'map-tap', enabled: true },
    { slug: 'krillion', enabled: true },
    { slug: 'wordle', enabled: true },
  ];
  install();
});

describe('trophyService.earnedForScores', () => {
  test('returns only trophies sourced from that score', async () => {
    trophies = [
      {
        user_id: 4,
        trophy_id: 'new_high_gold',
        awarded_at: '2026-12-04T14:00:00.000Z',
        source_score_id: 19,
        award_count: 1,
        game_id: 1,
        played_on: null,
      },
      {
        user_id: 4,
        trophy_id: 'podium_bronze',
        awarded_at: '2026-12-04T15:00:00.000Z',
        source_score_id: 30,
        award_count: 1,
        game_id: 1,
        played_on: '2026-12-04',
      },
      {
        user_id: 4,
        trophy_id: 'polyglot_5',
        awarded_at: '2026-12-01T12:00:00.000Z',
        source_score_id: 5,
        award_count: 1,
        game_id: null,
        played_on: null,
      },
    ];
    const byScore = await trophyService.earnedForScores([30, 19]);
    expect((byScore.get(30) || []).map((row) => row.trophy_id)).toEqual(['podium_bronze']);
    expect((byScore.get(19) || []).map((row) => row.trophy_id)).toEqual(['new_high_gold']);
  });
});

describe('trophyService.evaluateAfterScore', () => {
  test('awards game-scoped gold new high and gold podium separately', async () => {
    scores = [{
      user_id: 4,
      score_id: 10,
      game_id: 1,
      slug: 'map-tap',
      played_on: '2026-12-04',
      score: 400,
      guesses: null,
      solved: true,
      rank_basis: 'score',
      sort_direction: 'higher',
    }];
    const awarded = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 10,
      playedOn: '2026-12-04',
      game: {
        game_id: 1,
        slug: 'map-tap',
        name: 'Map Tap',
        rank_basis: 'score',
        sort_direction: 'higher',
      },
      saved: { score: 400, guesses: null, solved: true, score_id: 10 },
      historySansCurrent: [],
    });
    const ids = awarded.map((row) => row.trophy_id);
    expect(ids).toContain('first_filing');
    expect(ids).toContain('new_high_gold');
    expect(ids).toContain('podium_gold');
    expect(awarded.find((row) => row.trophy_id === 'podium_gold').game_slug).toBe('map-tap');
  });

  test('awards silver new high for second-best personal score', async () => {
    scores = [
      { user_id: 4, game_id: 1, slug: 'map-tap', played_on: '2026-12-03' },
      {
        user_id: 4,
        score_id: 11,
        game_id: 1,
        slug: 'map-tap',
        played_on: '2026-12-04',
        score: 200,
        guesses: null,
        solved: true,
        rank_basis: 'score',
        sort_direction: 'higher',
      },
    ];
    const awarded = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 11,
      playedOn: '2026-12-04',
      game: {
        game_id: 1,
        slug: 'map-tap',
        name: 'Map Tap',
        rank_basis: 'score',
        sort_direction: 'higher',
      },
      saved: { score: 200, guesses: null, solved: true, score_id: 11 },
      historySansCurrent: [{ score_id: 9, score: 400, guesses: null, solved: true }],
    });
    expect(awarded.map((row) => row.trophy_id)).toContain('new_high_silver');
    expect(awarded.map((row) => row.trophy_id)).not.toContain('new_high_gold');
  });

  test('counts bronze and gold podium as separate awards on different days', async () => {
    scores = [
      {
        user_id: 5, score_id: 10, game_id: 1, slug: 'map-tap', played_on: '2026-12-01',
        score: 300, solved: true, rank_basis: 'score', sort_direction: 'higher',
      },
      {
        user_id: 6, score_id: 11, game_id: 1, slug: 'map-tap', played_on: '2026-12-01',
        score: 200, solved: true, rank_basis: 'score', sort_direction: 'higher',
      },
      {
        user_id: 4, score_id: 1, game_id: 1, slug: 'map-tap', played_on: '2026-12-01',
        score: 100, solved: true, rank_basis: 'score', sort_direction: 'higher',
      },
    ];
    await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 1,
      playedOn: '2026-12-01',
      game: { game_id: 1, slug: 'map-tap', name: 'Map Tap', rank_basis: 'score', sort_direction: 'higher' },
      saved: { score: 100, guesses: null, solved: true, score_id: 1 },
      historySansCurrent: [],
    });
    scores.push({
      user_id: 4,
      score_id: 2,
      game_id: 1,
      slug: 'map-tap',
      played_on: '2026-12-02',
      score: 500,
      solved: true,
      rank_basis: 'score',
      sort_direction: 'higher',
    });
    await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 2,
      playedOn: '2026-12-02',
      game: { game_id: 1, slug: 'map-tap', name: 'Map Tap', rank_basis: 'score', sort_direction: 'higher' },
      saved: { score: 500, guesses: null, solved: true, score_id: 2 },
      historySansCurrent: [{ score_id: 1, score: 100, guesses: null, solved: true }],
    });
    const listed = await trophyService.listForUser(4);
    const bronze = listed.find((row) => row.trophy_id === 'podium_bronze');
    const gold = listed.find((row) => row.trophy_id === 'podium_gold');
    expect(bronze?.award_count).toBe(1);
    expect(gold?.award_count).toBe(1);
  });

  test('demotes podium gold to silver when usurped the same day', async () => {
    scores = [{
      user_id: 4,
      score_id: 1,
      game_id: 1,
      slug: 'map-tap',
      played_on: '2026-12-04',
      score: 200,
      solved: true,
      rank_basis: 'score',
      sort_direction: 'higher',
    }];
    await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 1,
      playedOn: '2026-12-04',
      game: { game_id: 1, slug: 'map-tap', name: 'Map Tap', rank_basis: 'score', sort_direction: 'higher' },
      saved: { score: 200, guesses: null, solved: true, score_id: 1 },
      historySansCurrent: [],
    });
    expect(trophies.some((row) => row.user_id === 4 && row.trophy_id === 'podium_gold')).toBe(true);

    scores.push({
      user_id: 8,
      score_id: 2,
      game_id: 1,
      slug: 'map-tap',
      played_on: '2026-12-04',
      score: 400,
      solved: true,
      rank_basis: 'score',
      sort_direction: 'higher',
    });
    const awarded = await trophyService.evaluateAfterScore({
      userId: 8,
      scoreId: 2,
      playedOn: '2026-12-04',
      game: { game_id: 1, slug: 'map-tap', name: 'Map Tap', rank_basis: 'score', sort_direction: 'higher' },
      saved: { score: 400, guesses: null, solved: true, score_id: 2 },
      historySansCurrent: [],
    });
    expect(awarded.map((row) => row.trophy_id)).toContain('podium_gold');
    expect(trophies.find((row) => row.user_id === 4 && row.played_on === '2026-12-04')?.trophy_id).toBe('podium_silver');
    expect(trophies.find((row) => row.user_id === 8 && row.played_on === '2026-12-04')?.trophy_id).toBe('podium_gold');
  });

  test('removes bronze when demoted to fourth the same day', async () => {
    scores = [
      {
        user_id: 4, score_id: 1, game_id: 1, slug: 'map-tap', played_on: '2026-12-04',
        score: 300, solved: true, rank_basis: 'score', sort_direction: 'higher',
      },
      {
        user_id: 5, score_id: 2, game_id: 1, slug: 'map-tap', played_on: '2026-12-04',
        score: 200, solved: true, rank_basis: 'score', sort_direction: 'higher',
      },
      {
        user_id: 6, score_id: 3, game_id: 1, slug: 'map-tap', played_on: '2026-12-04',
        score: 100, solved: true, rank_basis: 'score', sort_direction: 'higher',
      },
    ];
    await trophyService.syncPodiumForDay(1, '2026-12-04');
    expect(trophies.find((row) => row.user_id === 6)?.trophy_id).toBe('podium_bronze');

    scores.push({
      user_id: 7, score_id: 4, game_id: 1, slug: 'map-tap', played_on: '2026-12-04',
      score: 150, solved: true, rank_basis: 'score', sort_direction: 'higher',
    });
    await trophyService.syncPodiumForDay(1, '2026-12-04');
    expect(trophies.some((row) => row.user_id === 6 && String(row.trophy_id).startsWith('podium_'))).toBe(false);
    expect(trophies.find((row) => row.user_id === 7)?.trophy_id).toBe('podium_bronze');
  });

  test('awards silver on the fifth filing of the local day and keeps bronze', async () => {
    const now = new Date('2026-12-05T18:00:00.000Z');
    const stamp = (hour) => `2026-12-05T${String(hour).padStart(2, '0')}:00:00.000Z`;
    const gameFor = (id, slug, name) => ({
      game_id: id,
      slug,
      name,
      rank_basis: 'score',
      sort_direction: 'higher',
    });
    scores = [1, 2, 3].map((id) => ({
      user_id: 4,
      score_id: id,
      game_id: id,
      slug: `game-${id}`,
      played_on: `2026-11-0${id}`,
      created_at: stamp(10 + id),
      timezone: 'UTC',
    }));
    const third = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 3,
      playedOn: '2026-11-03',
      game: gameFor(3, 'game-3', 'Game 3'),
      saved: { score: 3, guesses: null, solved: true, score_id: 3 },
      historySansCurrent: [],
      timezone: 'UTC',
      now,
    });
    expect(third.map((row) => row.trophy_id)).toContain('day_games_bronze');
    expect(third.map((row) => row.trophy_id)).not.toContain('day_games_silver');

    scores.push({
      user_id: 4,
      score_id: 4,
      game_id: 4,
      slug: 'wordle',
      played_on: '2026-12-01',
      created_at: stamp(15),
      timezone: 'UTC',
    });
    scores.push({
      user_id: 4,
      score_id: 5,
      game_id: 5,
      slug: 'blird',
      played_on: '2026-12-06',
      created_at: stamp(16),
      timezone: 'UTC',
      score: 3,
      solved: true,
    });
    const fifth = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 5,
      playedOn: '2026-12-06',
      game: gameFor(5, 'blird', 'Blird'),
      saved: { score: 3, guesses: null, solved: true, score_id: 5 },
      historySansCurrent: [],
      timezone: 'UTC',
      now,
    });
    const silver = fifth.find((row) => row.trophy_id === 'day_games_silver');
    expect(silver?.title).toBe('Silver Games in a Day');
    expect(silver?.source_score_id).toBe(5);
    expect(trophies.find((row) => row.trophy_id === 'day_games_bronze')?.source_score_id).toBe(3);
    expect(fifth.map((row) => row.trophy_id)).not.toContain('day_games_gold');
    expect(fifth.map((row) => row.trophy_id)).not.toContain('filed_1');
    expect(fifth.map((row) => row.trophy_id)).not.toContain('filed_10');
  });

  test('keeps Redactle podium on the no-hints board and clears a hinted place', async () => {
    scores = [
      {
        user_id: 8,
        score_id: 1,
        game_id: 9,
        slug: 'redactle',
        played_on: '2026-12-05',
        guesses: 20,
        solved: true,
        hints: 0,
        rank_basis: 'guesses',
        sort_direction: 'lower',
        category: '',
      },
      {
        user_id: 4,
        score_id: 2,
        game_id: 9,
        slug: 'redactle',
        played_on: '2026-12-05',
        guesses: 8,
        solved: true,
        hints: 3,
        rank_basis: 'guesses',
        sort_direction: 'lower',
        category: '',
      },
    ];
    games[9] = { slug: 'redactle', name: 'Redactle' };
    trophies = [{
      user_id: 4,
      trophy_id: 'podium_gold',
      source_score_id: 2,
      awarded_at: '2026-12-05T12:00:00.000Z',
      award_count: 1,
      game_id: 9,
      played_on: '2026-12-05',
    }];
    const fair = await trophyService.evaluateAfterScore({
      userId: 8,
      scoreId: 1,
      playedOn: '2026-12-05',
      game: {
        game_id: 9,
        slug: 'redactle',
        name: 'Redactle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
      },
      saved: { score: null, guesses: 20, solved: true, score_id: 1 },
      historySansCurrent: [],
      hints: 0,
      timezone: 'UTC',
      now: new Date('2026-12-05T18:00:00.000Z'),
    });
    expect(fair.map((row) => row.trophy_id)).toContain('podium_gold');
    expect(trophies.find((row) => row.user_id === 8 && row.trophy_id === 'podium_gold')?.source_score_id).toBe(1);
    expect(trophies.some((row) => row.user_id === 4 && String(row.trophy_id).startsWith('podium_'))).toBe(false);

    const hinted = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 2,
      playedOn: '2026-12-05',
      game: {
        game_id: 9,
        slug: 'redactle',
        name: 'Redactle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
      },
      saved: { score: null, guesses: 8, solved: true, score_id: 2 },
      historySansCurrent: [],
      hints: 3,
      timezone: 'UTC',
      now: new Date('2026-12-05T18:00:00.000Z'),
    });
    expect(hinted.map((row) => row.trophy_id).some((id) => String(id).startsWith('podium_'))).toBe(false);
    expect(trophies.find((row) => row.user_id === 8 && row.trophy_id === 'podium_gold')?.source_score_id).toBe(1);
    expect(trophies.some((row) => row.user_id === 4 && String(row.trophy_id).startsWith('podium_'))).toBe(false);
  });

  test('awards gold for the only hinted Semantle on that board', async () => {
    scores = [{
      user_id: 4,
      score_id: 2,
      game_id: 10,
      slug: 'semantle',
      played_on: '2026-12-05',
      guesses: 40,
      solved: true,
      hints: 3,
      rank_basis: 'guesses',
      sort_direction: 'lower',
      category: '',
    }];
    games[10] = { slug: 'semantle', name: 'Semantle' };
    const awarded = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 2,
      playedOn: '2026-12-05',
      game: {
        game_id: 10,
        slug: 'semantle',
        name: 'Semantle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
      },
      saved: { score: null, guesses: 40, solved: true, score_id: 2 },
      historySansCurrent: [],
      hints: 3,
      timezone: 'UTC',
      now: new Date('2026-12-05T18:00:00.000Z'),
    });
    expect(awarded.map((row) => row.trophy_id)).toContain('podium_gold');
    expect(trophies.find((row) => row.user_id === 4 && row.trophy_id === 'podium_gold')?.source_score_id).toBe(2);
  });
});

describe('trophyService.featureTrophies', () => {
  test('keeps the day-game metal, Games Played, and podium in the three seals on that post', () => {
    const featured = trophyService.featureTrophies([
      { trophy_id: 'new_high_gold' },
      { trophy_id: 'podium_gold' },
      { trophy_id: 'daily_sweep' },
      { trophy_id: 'filed_10' },
      { trophy_id: 'day_games_silver' },
    ]);
    expect(featured.map((row) => row.trophy_id)).toEqual([
      'day_games_silver',
      'filed_10',
      'podium_gold',
    ]);
  });
});

describe('trophyService.backfillHistorical', () => {
  test('rebuilds global and metal awards including day podium', async () => {
    scores = [
      {
        score_id: 1,
        user_id: 4,
        game_id: 1,
        slug: 'map-tap',
        game_name: 'Map Tap',
        score: 100,
        guesses: null,
        solved: true,
        played_on: '2026-11-28',
        created_at: '2026-11-28T12:00:00.000Z',
        rank_basis: 'score',
        sort_direction: 'higher',
        guess_cap: null,
      },
      {
        score_id: 2,
        user_id: 4,
        game_id: 2,
        slug: 'krillion',
        game_name: 'Krillion',
        score: 200,
        guesses: null,
        solved: true,
        played_on: '2026-11-29',
        created_at: '2026-11-29T12:00:00.000Z',
        rank_basis: 'score',
        sort_direction: 'higher',
        guess_cap: null,
      },
      {
        score_id: 3,
        user_id: 4,
        game_id: 1,
        slug: 'map-tap',
        game_name: 'Map Tap',
        score: 300,
        guesses: null,
        solved: true,
        played_on: '2026-11-29',
        created_at: '2026-11-29T13:00:00.000Z',
        rank_basis: 'score',
        sort_direction: 'higher',
        guess_cap: null,
      },
      {
        score_id: 4,
        user_id: 4,
        game_id: 4,
        slug: 'wordle',
        game_name: 'Wordle',
        score: null,
        guesses: 3,
        solved: true,
        played_on: '2026-11-29',
        created_at: '2026-11-29T14:00:00.000Z',
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
      },
    ];

    const result = await trophyService.backfillHistorical({ clear: true });
    expect(result.users).toBe(1);
    expect(result.cleared).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'first_filing')).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'new_high_gold' && row.game_id === 1)).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'new_high_gold' && row.game_id === 2)).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'daily_sweep')).toBe(false);
    expect(trophies.some((row) => row.trophy_id === 'podium_gold' && row.game_id === 1)).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'day_games_bronze')).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'day_games_silver')).toBe(false);
    expect(trophies.some((row) => row.trophy_id === 'filed_1')).toBe(true);
    expect(trophies.find((row) => row.trophy_id === 'filed_1')?.source_score_id).toBe(1);
  });
});

describe('trophyService volume', () => {
  const stamp = (index) => `2026-12-01T${String(index).padStart(2, '0')}:00:00.000Z`;

  test('awards 10 Games Played only on the tenth score', async () => {
    scores = Array.from({ length: 10 }, (_, index) => ({
      user_id: 4,
      score_id: index + 1,
      game_id: 1,
      slug: 'wordle',
      played_on: '2026-12-01',
      created_at: stamp(index),
      timezone: 'UTC',
      score: 100,
      solved: true,
    }));
    const awarded = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 10,
      playedOn: '2026-12-01',
      game: {
        game_id: 1,
        slug: 'wordle',
        name: 'Wordle',
        rank_basis: 'score',
        sort_direction: 'higher',
      },
      saved: { score: 100, guesses: null, solved: true, score_id: 10 },
      historySansCurrent: scores.slice(0, 9),
      timezone: 'UTC',
      now: new Date(stamp(9)),
    });
    expect(awarded.find((row) => row.trophy_id === 'filed_10')?.source_score_id).toBe(10);
    expect(awarded.find((row) => row.trophy_id === 'game_filed_10')?.source_score_id).toBe(10);
    expect(awarded.map((row) => row.trophy_id)).not.toContain('filed_1');
  });

  test('repair attaches each Games Played threshold to the score that crossed it', async () => {
    scores = Array.from({ length: 11 }, (_, index) => ({
      score_id: index + 1,
      user_id: 4,
      game_id: index < 10 ? 1 : 2,
      slug: index < 10 ? 'wordle' : 'blird',
      played_on: '2026-12-01',
      created_at: stamp(index),
      timezone: 'UTC',
      score: 100,
      solved: true,
      rank_basis: 'score',
      sort_direction: 'higher',
    }));
    trophies = [{
      user_id: 4,
      trophy_id: 'filed_10',
      source_score_id: 11,
      game_id: null,
      award_count: 1,
    }];
    const result = await trophyService.repairAwards();
    expect(trophies.find((row) => row.trophy_id === 'filed_1')?.source_score_id).toBe(1);
    expect(trophies.find((row) => row.trophy_id === 'filed_10')?.source_score_id).toBe(10);
    expect(trophies.find((row) => row.trophy_id === 'game_filed_10')?.source_score_id).toBe(10);
    expect(trophies.find((row) => row.trophy_id === 'game_filed_10')?.game_id).toBe(1);
    expect(trophies.find((row) => row.trophy_id === 'game_filed_1' && row.game_id === 2)?.source_score_id).toBe(11);
    expect(result.volume).toBe(5);
    expect(trophies.some((row) => row.trophy_id === 'daily_sweep')).toBe(false);
  });

  test('awards Full Desk only after five enabled games are filed that day', async () => {
    enabledRows = ['map-tap', 'krillion', 'wordle', 'blird', 'fermi'].map((slug) => ({
      slug,
      enabled: true,
    }));
    const day = '2026-12-06';
    scores = enabledRows.map((row, index) => ({
      user_id: 4,
      score_id: index + 1,
      game_id: index + 1,
      slug: row.slug,
      played_on: day,
      created_at: `2026-12-06T${String(10 + index).padStart(2, '0')}:00:00.000Z`,
      score: 10,
      solved: true,
      rank_basis: 'score',
      sort_direction: 'higher',
    }));
    const awarded = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 5,
      playedOn: day,
      game: {
        game_id: 5,
        slug: 'fermi',
        name: 'Fermi',
        rank_basis: 'score',
        sort_direction: 'lower',
      },
      saved: { score: 10, guesses: null, solved: true, score_id: 5 },
      historySansCurrent: [],
      timezone: 'UTC',
      now: new Date('2026-12-06T18:00:00.000Z'),
    });
    expect(awarded.map((row) => row.trophy_id)).toContain('daily_sweep');
  });
});

describe('trophyService week streak', () => {
  const isoPlus = (start, offset) => {
    const [year, month, day] = start.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
  };

  const fileOn = (scoreId, iso) => ({
    user_id: 4,
    score_id: scoreId,
    game_id: 4,
    slug: 'wordle',
    played_on: iso,
    created_at: `${iso}T15:00:00.000Z`,
    timezone: 'UTC',
    score: 10,
    solved: true,
    rank_basis: 'score',
    sort_direction: 'higher',
  });

  const post = (scoreId, iso) => trophyService.evaluateAfterScore({
    userId: 4,
    scoreId,
    playedOn: iso,
    game: {
      game_id: 4,
      slug: 'wordle',
      name: 'Wordle',
      rank_basis: 'score',
      sort_direction: 'higher',
    },
    saved: { score: 10, guesses: null, solved: true, score_id: scoreId },
    historySansCurrent: scores.filter((row) => row.score_id !== scoreId),
    timezone: 'UTC',
    now: new Date(`${iso}T15:00:00.000Z`),
  });

  const weekRows = () => trophies.filter((row) => row.trophy_id === 'week_streak_7');

  test('assigns Seven Straight to the post that files the seventh day, once per week', async () => {
    const start = '2026-11-30';
    scores = [];
    for (let index = 0; index < 6; index += 1) {
      scores.push(fileOn(index + 1, isoPlus(start, index)));
      const awarded = await post(index + 1, isoPlus(start, index));
      expect(awarded.map((row) => row.trophy_id)).not.toContain('week_streak_7');
    }
    scores.push(fileOn(7, isoPlus(start, 6)));
    const seventh = await post(7, isoPlus(start, 6));
    expect(seventh.find((row) => row.trophy_id === 'week_streak_7')?.source_score_id).toBe(7);
    expect(weekRows()).toHaveLength(1);
    expect(weekRows()[0].played_on).toBe(start);

    scores.push(fileOn(8, isoPlus(start, 6)));
    const later = await post(8, isoPlus(start, 6));
    expect(later.map((row) => row.trophy_id)).not.toContain('week_streak_7');
    expect(weekRows()).toHaveLength(1);
    expect(weekRows()[0].source_score_id).toBe(7);

    const next = '2026-12-07';
    for (let index = 0; index < 7; index += 1) {
      const scoreId = 9 + index;
      scores.push(fileOn(scoreId, isoPlus(next, index)));
      const awarded = await post(scoreId, isoPlus(next, index));
      if (index < 6) expect(awarded.map((row) => row.trophy_id)).not.toContain('week_streak_7');
    }
    expect(weekRows()).toHaveLength(2);
    expect(weekRows().find((row) => row.played_on === next)?.source_score_id).toBe(15);
    const listed = await trophyService.listForUser(4);
    expect(listed.find((row) => row.trophy_id === 'week_streak_7')?.award_count).toBe(2);
  });

  test('does not award a week that misses a day', async () => {
    const days = [0, 1, 3, 4, 5, 6].map((offset) => isoPlus('2026-11-30', offset));
    scores = days.map((iso, index) => fileOn(index + 1, iso));
    const awarded = await post(6, days[5]);
    expect(awarded.map((row) => row.trophy_id)).not.toContain('week_streak_7');
    expect(weekRows()).toHaveLength(0);
  });

  test('backfill rebuilds only Seven Straight and keeps the triggering post', async () => {
    const start = '2026-11-30';
    scores = Array.from({ length: 8 }, (_, index) => fileOn(index + 1, isoPlus(start, index < 7 ? index : 6)));
    trophies = [{
      user_id: 4,
      trophy_id: 'first_filing',
      source_score_id: 1,
      award_count: 1,
      game_id: null,
      played_on: null,
    }, {
      user_id: 4,
      trophy_id: 'week_streak_7',
      source_score_id: 1,
      award_count: 1,
      game_id: null,
      played_on: null,
    }];
    const result = await trophyService.backfillWeekStreak();
    expect(result.awards).toBe(1);
    expect(trophies.some((row) => row.trophy_id === 'first_filing')).toBe(true);
    const weeks = weekRows();
    expect(weeks).toHaveLength(1);
    expect(weeks[0].source_score_id).toBe(7);
    expect(weeks[0].played_on).toBe(start);
  });
});
