jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

const { query } = require('../../server/db');
const trophyQueries = require('../../server/queries/trophyQueries');
const trophyService = require('../../server/services/trophyService');

let trophies;
let scores;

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
    if (String(row.trophy_id).startsWith('podium_') || row.trophy_id === 'polyglot_5') {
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
      const [gameId, day, category = ''] = params;
      return {
        rows: scores
          .filter((row) => (
            Number(row.game_id) === Number(gameId)
            && row.played_on === day
            && (row.category || '') === category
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
      const [gameId, day, category = ''] = params;
      const keep = new Set(
        scores
          .filter((row) => Number(row.game_id) === Number(gameId) && (row.category || '') === category)
          .map((row) => Number(row.score_id))
      );
      trophies = trophies.filter((row) => !(
        Number(row.game_id) === Number(gameId)
        && row.played_on === day
        && String(row.trophy_id).startsWith('podium_')
        && keep.has(Number(row.source_score_id))
      ));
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
    if (sql === trophyQueries.countScoresOnDay) {
      const [userId, day] = params;
      return {
        rows: [{
          count: scores.filter((row) => row.user_id === Number(userId) && row.played_on === day).length,
        }],
      };
    }
    if (sql === trophyQueries.insertPolyglotDay) {
      const [userId, scoreId, awardedAt, day] = params;
      const existing = trophies.find((row) => (
        row.user_id === userId
        && row.trophy_id === 'polyglot_5'
        && row.played_on === day
      ));
      if (existing) return { rows: [] };
      const row = {
        user_id: userId,
        trophy_id: 'polyglot_5',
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
      return {
        rows: [
          { slug: 'map-tap', enabled: true },
          { slug: 'krillion', enabled: true },
          { slug: 'wordle', enabled: true },
        ],
      };
    }
    if (sql === trophyQueries.clearAll) {
      trophies = [];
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

  test('awards 5 Games Played Today on the fifth post of that day', async () => {
    const day = '2026-12-05';
    const gameFor = (id, slug, name) => ({
      game_id: id,
      slug,
      name,
      rank_basis: 'score',
      sort_direction: 'higher',
    });
    scores = [
      { user_id: 4, score_id: 41, game_id: 1, slug: 'map-tap', played_on: day },
      { user_id: 4, score_id: 42, game_id: 2, slug: 'krillion', played_on: day },
      { user_id: 4, score_id: 43, game_id: 4, slug: 'wordle', played_on: day },
      { user_id: 4, score_id: 44, game_id: 5, slug: 'fermi', played_on: day },
    ];
    games[5] = { slug: 'fermi', name: 'Fermi' };
    const fourth = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 44,
      playedOn: day,
      game: gameFor(5, 'fermi', 'Fermi'),
      saved: { score: 10, guesses: null, solved: true, score_id: 44 },
      historySansCurrent: [],
    });
    expect(fourth.map((row) => row.trophy_id)).not.toContain('polyglot_5');

    scores.push({
      user_id: 4,
      score_id: 50,
      game_id: 6,
      slug: 'blird',
      played_on: day,
      score: 3,
      solved: true,
    });
    games[6] = { slug: 'blird', name: 'Blird' };
    const fifth = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 50,
      playedOn: day,
      game: gameFor(6, 'blird', 'Blird'),
      saved: { score: 3, guesses: null, solved: true, score_id: 50 },
      historySansCurrent: [],
    });
    const seal = fifth.find((row) => row.trophy_id === 'polyglot_5');
    expect(seal?.title).toBe('5 Games Played Today');
    expect(seal?.source_score_id).toBe(50);
    expect(trophies.find((row) => row.trophy_id === 'polyglot_5')?.played_on).toBe(day);

    scores.push({
      user_id: 4,
      score_id: 51,
      game_id: 7,
      slug: 'songless',
      played_on: day,
      score: 1,
      solved: true,
    });
    const sixth = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 51,
      playedOn: day,
      game: gameFor(7, 'songless', 'Songless'),
      saved: { score: 1, guesses: null, solved: true, score_id: 51 },
      historySansCurrent: [],
    });
    expect(sixth.map((row) => row.trophy_id)).not.toContain('polyglot_5');
    expect(trophies.filter((row) => row.trophy_id === 'polyglot_5')).toHaveLength(1);
    expect(trophies.find((row) => row.trophy_id === 'polyglot_5')?.source_score_id).toBe(50);
  });

  test('awards 5 Games Played Today again on a later day', async () => {
    const firstDay = '2026-12-05';
    const secondDay = '2026-12-06';
    scores = [1, 2, 3, 4, 5].map((id) => ({
      user_id: 4,
      score_id: id,
      game_id: id,
      slug: `game-${id}`,
      played_on: firstDay,
    }));
    trophies.push({
      user_id: 4,
      trophy_id: 'polyglot_5',
      source_score_id: 5,
      awarded_at: '2026-12-05T12:00:00.000Z',
      award_count: 1,
      game_id: null,
      played_on: firstDay,
    });
    scores.push(
      ...[6, 7, 8, 9, 10].map((id) => ({
        user_id: 4,
        score_id: id,
        game_id: id,
        slug: `game-${id}`,
        played_on: secondDay,
      }))
    );
    const awarded = await trophyService.evaluateAfterScore({
      userId: 4,
      scoreId: 10,
      playedOn: secondDay,
      game: { game_id: 10, slug: 'game-10', name: 'Game 10', rank_basis: 'score', sort_direction: 'higher' },
      saved: { score: 1, guesses: null, solved: true, score_id: 10 },
      historySansCurrent: [],
    });
    expect(awarded.map((row) => row.trophy_id)).toContain('polyglot_5');
    const days = trophies.filter((row) => row.trophy_id === 'polyglot_5').map((row) => row.played_on);
    expect(days).toEqual(expect.arrayContaining([firstDay, secondDay]));
    expect(trophies.find((row) => row.played_on === firstDay)?.source_score_id).toBe(5);
    expect(trophies.find((row) => row.played_on === secondDay)?.source_score_id).toBe(10);
  });
});

describe('trophyService.featureTrophies', () => {
  test('keeps 5 Games Played Today in the three seals on that post', () => {
    const featured = trophyService.featureTrophies([
      { trophy_id: 'new_high_gold' },
      { trophy_id: 'podium_gold' },
      { trophy_id: 'daily_sweep' },
      { trophy_id: 'polyglot_5' },
    ]);
    expect(featured.map((row) => row.trophy_id)).toEqual([
      'polyglot_5',
      'new_high_gold',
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
    expect(trophies.some((row) => row.trophy_id === 'daily_sweep')).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'podium_gold' && row.game_id === 1)).toBe(true);
    expect(trophies.some((row) => row.trophy_id === 'polyglot_5')).toBe(false);
  });
});
