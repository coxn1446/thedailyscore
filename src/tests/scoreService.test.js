jest.mock('../../server/services/pushService', () => ({
  notifyCrown: jest.fn(() => Promise.resolve({ sent: 0 })),
  notifyScore: jest.fn(() => Promise.resolve({ sent: 0 })),
}));

jest.mock('../../server/services/trophyService', () => ({
  evaluateAfterScore: jest.fn(() => Promise.resolve([])),
}));

jest.mock('../../server/db', () => {
  const query = jest.fn();
  return {
    isDbHealthy: jest.fn(),
    query,
    withTransaction: jest.fn(async (fn) => fn({ query })),
  };
});

const { isDbHealthy, query } = require('../../server/db');
const blockQueries = require('../../server/queries/blockQueries');
const scoreQueries = require('../../server/queries/scoreQueries');
const parlorQueries = require('../../server/queries/parlorQueries');
const scoreService = require('../../server/services/scoreService');
const { fixtures } = require('../../server/parsers/fixtures');

const catalog = [
  { game_id: 1, slug: 'map-tap', name: 'Map Tap', sort_direction: 'higher', rank_basis: 'score', board: 'daily', min_entries: null, sort_order: 1 },
  { game_id: 2, slug: 'krillion', name: 'Krillion', sort_direction: 'higher', rank_basis: 'score', board: 'daily', min_entries: null, sort_order: 2 },
  { game_id: 3, slug: 'size-it-up', name: 'Size it Up', sort_direction: 'higher', rank_basis: 'score', board: 'daily', min_entries: null, sort_order: 3 },
  { game_id: 4, slug: 'wordle', name: 'Wordle', sort_direction: 'lower', rank_basis: 'guesses', board: 'weekly', min_entries: 4, guess_cap: 6, sort_order: 4 },
  { game_id: 5, slug: 'redactle', name: 'Redactle', sort_direction: 'lower', rank_basis: 'guesses', board: 'daily', min_entries: null, guess_cap: null, sort_order: 5 },
  { game_id: 7, slug: 'semantle', name: 'Semantle', sort_direction: 'lower', rank_basis: 'guesses', board: 'daily', min_entries: null, guess_cap: null, sort_order: 7 },
  { game_id: 10, slug: 'fermi', name: 'Fermi', sort_direction: 'lower', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 10 },
  { game_id: 11, slug: 'hivemind', name: 'Hivemind', sort_direction: 'higher', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 11, active: false },
  { game_id: 12, slug: 'noillirk', name: 'Noillirk', sort_direction: 'higher', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 12 },
  { game_id: 22, slug: 'travle', name: 'Travle', sort_direction: 'lower', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 22, active: true },
  { game_id: 23, slug: 'factoroid', name: 'Factoroid', sort_direction: 'higher', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 23, active: false },
  { game_id: 24, slug: 'globle', name: 'Globle', sort_direction: 'lower', rank_basis: 'guesses', board: 'daily', min_entries: null, guess_cap: null, sort_order: 24, active: true },
  { game_id: 25, slug: 'flagle', name: 'Flagle', sort_direction: 'lower', rank_basis: 'guesses', board: 'daily', min_entries: null, guess_cap: 6, sort_order: 25, active: true },
  { game_id: 26, slug: 'paint-swirl', name: 'PaintSwirl', sort_direction: 'higher', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 26, active: true },
  { game_id: 27, slug: 'cinenerdle', name: 'CineNerdle', sort_direction: 'lower', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 27, active: true },
  { game_id: 17, slug: 'songless', name: 'Songless', sort_direction: 'lower', rank_basis: 'score', board: 'daily', min_entries: null, guess_cap: null, sort_order: 17 },
];

const groups = [
  { group_id: 10, name: 'Sunday desk', timezone: 'America/New_York', archived: false },
  { group_id: 11, name: 'Monday desk', timezone: 'America/Chicago', archived: false },
  { group_id: 12, name: 'Quiet desk', timezone: 'America/New_York', archived: false },
  { group_id: 13, name: 'Closed desk', timezone: 'UTC', archived: true },
];

const memberships = [
  { group_id: 10, user_id: 4 },
  { group_id: 11, user_id: 4 },
  { group_id: 12, user_id: 4 },
  { group_id: 13, user_id: 4 },
  { group_id: 10, user_id: 8 },
];

const enabled = {
  10: new Set(['krillion', 'wordle', 'map-tap', 'size-it-up', 'redactle', 'semantle']),
  11: new Set(['krillion', 'wordle']),
  12: new Set(['wordle']),
  13: new Set(['krillion', 'wordle']),
};

const krillion = fixtures.find((fixture) => fixture.slug === 'krillion');
const wordle = fixtures.find((fixture) => fixture.slug === 'wordle');

let scores;
let publications;
let nextId;

const installQuery = () => {
  query.mockImplementation(async (sql, params) => {
    if (sql === scoreQueries.findGameBySlug) {
      const game = catalog.find((row) => row.slug === params[0]);
      return { rows: game ? [game] : [] };
    }
    if (sql === scoreQueries.listDestinations) {
      const [userId, slug] = params;
      const rows = groups.filter((group) => {
        if (group.archived) return false;
        const member = memberships.some((row) => row.group_id === group.group_id && row.user_id === userId);
        return member && enabled[group.group_id].has(slug);
      });
      rows.sort((a, b) => a.name.localeCompare(b.name) || a.group_id - b.group_id);
      return { rows };
    }
    if (sql === scoreQueries.upsertScore) {
      const [userId, gameId, puzzleNumber, rawPaste, snippet, score, guesses, solved, playedOn, durationSeconds, hints, category, genres, source] = params;
      const genre = category || '';
      const existing = scores.find(
        (row) => (
          row.user_id === userId
          && row.game_id === gameId
          && row.puzzle_number === puzzleNumber
          && (row.category || '') === genre
        )
      );
      if (existing) return { rows: [] };
      const parsedGenres = typeof genres === 'string' && genres ? JSON.parse(genres) : [];
      const created = {
        score_id: nextId,
        user_id: userId,
        game_id: gameId,
        puzzle_number: puzzleNumber,
        raw_paste: rawPaste,
        snippet,
        score,
        guesses,
        solved,
        played_on: playedOn,
        duration_seconds: durationSeconds ?? null,
        hints: hints ?? null,
        category: genre,
        genres: parsedGenres,
        source: source || 'daily_score',
      };
      nextId += 1;
      scores.push(created);
      return { rows: [created] };
    }
    if (sql === scoreQueries.findSonglessScore) {
      const [userId, gameId, puzzleNumber] = params;
      const score = scores.find((row) => (
        row.user_id === userId
        && row.game_id === gameId
        && row.puzzle_number === puzzleNumber
      ));
      return { rows: score ? [score] : [] };
    }
    if (sql === scoreQueries.appendSonglessGenres) {
      const [scoreId, userId, genres, snippet] = params;
      const score = scores.find((row) => row.score_id === scoreId && row.user_id === userId);
      if (!score) return { rows: [] };
      score.genres = JSON.parse(genres);
      score.snippet = snippet;
      score.category = '';
      return { rows: [score] };
    }
    if (sql === scoreQueries.listSonglessScores) {
      const [userId, gameId] = params;
      return {
        rows: scores.filter((row) => row.user_id === userId && row.game_id === gameId),
      };
    }
    if (sql === parlorQueries.todayFilings) return { rows: [] };
    if (sql === scoreQueries.listUserGameScores) {
      const [userId, gameId, category = ''] = params;
      return {
        rows: scores
          .filter((row) => (
            row.user_id === userId
            && row.game_id === gameId
            && (row.category || '') === category
          ))
          .map((row) => ({
            score_id: row.score_id,
            played_on: row.played_on,
            score: row.score,
            guesses: row.guesses,
            solved: row.solved,
            puzzle_number: row.puzzle_number,
            category: row.category || '',
          })),
      };
    }
    if (sql === scoreQueries.deletePublications) {
      publications = publications.filter((row) => row.score_id !== params[0]);
      return { rows: [] };
    }
    if (sql === scoreQueries.setScoreCaption) {
      const score = scores.find((row) => row.score_id === params[0] && row.user_id === params[1]);
      if (!score) return { rows: [] };
      score.caption = params[2];
      return { rows: [{ caption: params[2] }] };
    }
    if (sql === scoreQueries.setScoreImage) {
      const score = scores.find((row) => row.score_id === params[0] && row.user_id === params[1]);
      if (!score) return { rows: [] };
      score.image_url = params[2];
      return { rows: [{ image_url: params[2] }] };
    }
    if (sql === scoreQueries.insertPublication) {
      publications.push({ score_id: params[0], group_id: params[1] });
      return { rows: [] };
    }
    if (sql === scoreQueries.listDailyBoard) {
      const [gameId, groupIds] = params;
      const rows = [];
      for (const pub of publications) {
        if (!groupIds.includes(pub.group_id)) continue;
        const score = scores.find((row) => row.score_id === pub.score_id);
        if (!score || score.game_id !== gameId || score.score == null) continue;
        rows.push({
          score_id: score.score_id,
          user_id: score.user_id,
          group_id: pub.group_id,
          value: score.score,
        });
      }
      return { rows };
    }
    if (sql === scoreQueries.listGlobalRows) return { rows: [] };
    if (sql === scoreQueries.listPuzzleBoard) {
      const [gameId, puzzleNumber, groupIds] = params;
      const rows = [];
      for (const pub of publications) {
        if (!groupIds.includes(pub.group_id)) continue;
        const score = scores.find((row) => row.score_id === pub.score_id);
        if (!score || score.game_id !== gameId || score.puzzle_number !== puzzleNumber) continue;
        rows.push({
          score_id: score.score_id,
          user_id: score.user_id,
          group_id: pub.group_id,
          value: score.solved === false && score.guesses != null ? 10000 : (score.guesses != null ? score.guesses : 7),
        });
      }
      return { rows };
    }
    throw new Error(`unexpected sql: ${String(sql).slice(0, 80)}`);
  });
};

describe('scoreService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    isDbHealthy.mockReturnValue(true);
    scores = [];
    publications = [];
    nextId = 1;
    installQuery();
  });

  test('previews Krillion for enabled groups and writes nothing', async () => {
    const preview = await scoreService.preview(4, krillion.paste, krillion.now);
    expect(preview.game.slug).toBe('krillion');
    expect(preview.puzzle_number).toBe(74);
    expect(preview.score).toBe(355);
    expect(preview.groups.map((group) => group.name)).toEqual(['Monday desk', 'Sunday desk']);
    expect(scores).toHaveLength(0);
    expect(publications).toHaveLength(0);
  });

  test('previews a Fermi multiple', async () => {
    const fermi = fixtures.find((fixture) => fixture.slug === 'fermi');
    const preview = await scoreService.preview(4, fermi.paste, fermi.now);
    expect(preview.game).toMatchObject({ slug: 'fermi', sort_direction: 'lower', rank_basis: 'score' });
    await expect(scoreService.preview(4, [
      '🐝 PlayPinDrop Hivemind #24',
      '⬡⬛🍯🟨🔍',
      '434 / 1000 · Forager',
      'https://playpindrop.app/hivemind?r=tbiv0i31',
    ].join('\n'))).rejects.toMatchObject({ status: 400 });
    const travle = fixtures.find((fixture) => fixture.slug === 'travle');
    const route = await scoreService.preview(4, travle.paste, travle.now);
    expect(route.game).toMatchObject({ slug: 'travle', sort_direction: 'lower', rank_basis: 'score' });
    expect(route.score).toBe(0);
    expect(route.puzzle_number).toBe(1470);
    const travleMiss = await scoreService.preview(4, '#travle #1478 (2 away)\n🟥🟧🟧🟧🟩🟧🟧\nhttps://travle.earth', travle.now);
    expect(travleMiss).toMatchObject({
      puzzle_number: 1478,
      score: null,
      guesses: null,
      solved: false,
    });
    const globle = fixtures.find((fixture) => fixture.slug === 'globle');
    const globlePreview = await scoreService.preview(4, globle.paste, globle.now);
    expect(globlePreview.game).toMatchObject({ slug: 'globle', sort_direction: 'lower', rank_basis: 'guesses' });
    expect(globlePreview.guesses).toBe(8);
    const flagle = fixtures.find((fixture) => fixture.slug === 'flagle');
    const flaglePreview = await scoreService.preview(4, flagle.paste, flagle.now);
    expect(flaglePreview.game).toMatchObject({ slug: 'flagle', guess_cap: 6, rank_basis: 'guesses' });
    const paint = fixtures.find((fixture) => fixture.slug === 'paint-swirl');
    const paintPreview = await scoreService.preview(4, paint.paste, paint.now);
    expect(paintPreview.game).toMatchObject({ slug: 'paint-swirl', sort_direction: 'higher', rank_basis: 'score' });
    expect(paintPreview.score).toBe(210);
    const cine = fixtures.find((fixture) => fixture.slug === 'cinenerdle');
    const cinePreview = await scoreService.preview(4, cine.paste, cine.now);
    expect(cinePreview.game).toMatchObject({ slug: 'cinenerdle', sort_direction: 'lower', rank_basis: 'score' });
    expect(cinePreview.score).toBe(9);
    await expect(scoreService.preview(4, [
      'https://factoroid.io',
      'Sunday, December 27',
      '1000/1000',
      'I reached the Exosphere! 🌕',
    ].join('\n'), new Date('2026-12-27T18:00:00.000Z'))).rejects.toMatchObject({ status: 400 });
    const noillirk = fixtures.find((fixture) => fixture.slug === 'noillirk');
    const climb = await scoreService.preview(4, noillirk.paste, noillirk.now);
    expect(climb.game).toMatchObject({ slug: 'noillirk', sort_direction: 'higher', rank_basis: 'score' });
    expect(climb.puzzle_number).toBe(1);
    expect(climb.score).toBe(1922);
    expect(climb.snippet).toBe('THE LOW CLOUDS\n⬛🟨⬛⬛🟨⬛🟨');
    expect(preview.puzzle_number).toBe(115);
    expect(preview.score).toBe(27.6);
    expect(scores).toHaveLength(0);
  });

  test('publishes to both Krillion groups and ranks a higher score ahead', async () => {
    const posted = await scoreService.confirm(4, krillion.paste, krillion.now);
    expect(posted.source).toBe('daily_score');
    expect(posted.personal).toEqual({ best_week: true, best_all: true });
    expect(posted.groups).toEqual([
      { group_id: 11, name: 'Monday desk', rank: 1 },
      { group_id: 10, name: 'Sunday desk', rank: 1 },
    ]);
    expect(publications.map((row) => row.group_id).sort()).toEqual([10, 11]);
    expect(scores).toHaveLength(1);

    const lower = await scoreService.confirm(8, 'Krillion #74 🦐\n200\n', krillion.now);
    expect(lower.groups).toEqual([{ group_id: 10, name: 'Sunday desk', rank: 2 }]);
    expect(scores.find((row) => row.user_id === 4).score).toBe(355);
    expect(scores.find((row) => row.user_id === 8).score).toBe(200);
    expect(publications.filter((row) => row.group_id === 12)).toHaveLength(0);
    expect(publications.filter((row) => row.group_id === 13)).toHaveLength(0);
  });

  test('rejects a second upload of the same puzzle and keeps the first score', async () => {
    await scoreService.confirm(4, krillion.paste, krillion.now);
    await scoreService.confirm(8, 'Krillion #74 🦐\n400\n', krillion.now);
    await expect(scoreService.confirm(4, 'Krillion #74 🦐\n500\n', krillion.now)).rejects.toMatchObject({
      status: 409,
      message: "you've already uploaded this score",
    });
    expect(scores.find((row) => row.user_id === 4).score).toBe(355);
    expect(scores.find((row) => row.user_id === 8).score).toBe(400);

    const earlier = await scoreService.confirm(4, 'Krillion #73 🦐\n120\n', krillion.now);
    expect(earlier.personal).toEqual({ best_week: false, best_all: false });
    expect(earlier.puzzle_number).toBe(73);
    expect(earlier.score).toBe(120);
    expect(scores.filter((row) => row.user_id === 4)).toHaveLength(2);
  });

  test('saves an unsolved Wordle and ranks it behind a solve', async () => {
    const missed = await scoreService.confirm(4, 'Wordle 1,234 X/6\n\n⬛⬛⬛⬛⬛', wordle.now);
    expect(missed.guesses).toBeNull();
    expect(missed.score).toBeNull();
    expect(missed.solved).toBe(false);
    expect(missed.personal).toEqual({ best_week: false, best_all: false });
    expect(missed.groups.every((group) => group.rank === 1)).toBe(true);
    const stored = scores.find((row) => row.user_id === 4);
    expect(stored).toMatchObject({ guesses: null, score: null, solved: false });

    const solved = await scoreService.confirm(8, 'Wordle 1234 2/6\n\n🟩🟩🟩🟩🟩', wordle.now);
    expect(solved.groups).toEqual([{ group_id: 10, name: 'Sunday desk', rank: 1 }]);
    expect(scores.find((row) => row.user_id === 4).guesses).toBeNull();

    await expect(scoreService.confirm(4, wordle.paste, wordle.now)).rejects.toMatchObject({
      status: 409,
      message: "you've already uploaded this score",
    });
    expect(scores.find((row) => row.user_id === 4).guesses).toBeNull();
    expect(scores.filter((row) => row.user_id === 4)).toHaveLength(1);
    expect(scores.find((row) => row.user_id === 8).guesses).toBe(2);
  });

  test('saves an unsolved Travle miss', async () => {
    const travle = fixtures.find((fixture) => fixture.slug === 'travle');
    const missed = await scoreService.confirm(
      4,
      '#travle #1478 (2 away)\n🟥🟧🟧🟧🟩🟧🟧\nhttps://travle.earth',
      new Date('2026-12-31T15:00:00.000Z')
    );
    expect(missed).toMatchObject({
      puzzle_number: 1478,
      score: null,
      guesses: null,
      solved: false,
    });
    expect(missed.personal).toEqual({ best_week: false, best_all: false });
    expect(scores.find((row) => row.user_id === 4)).toMatchObject({
      score: null,
      guesses: null,
      solved: false,
    });
  });

  test('saves a Redactle solve and ranks a give-up by its guess count', async () => {
    const cracked = [
      'I cracked Redactle #1671 in 35 guesses!',
      '🎲 35 | 🔥 3 | Avg 28.15 | Hints: none | ⏱️ 5m19s',
    ].join('\n');
    const gaveUp = [
      'I gave up on Redactle #1671 after 76 guesses.',
      '🎲 76 | 🔥 9 | Avg 38.38 | Hints👆3, 💬1 | ⏱️ 16m16s',
    ].join('\n');
    const posted = await scoreService.confirm(4, cracked, new Date('2026-11-02T15:00:00.000Z'));
    expect(posted).toMatchObject({
      puzzle_number: 1671,
      score: null,
      guesses: 35,
      solved: true,
      duration_seconds: 319,
      hints: 0,
    });
    expect(posted.game.guess_cap).toBeNull();
    expect(scores[0]).toMatchObject({ guesses: 35, duration_seconds: 319, hints: 0, solved: true });

    const missed = await scoreService.confirm(8, gaveUp, new Date('2026-11-02T15:00:00.000Z'));
    expect(missed).toMatchObject({ guesses: 76, solved: false, duration_seconds: 976, hints: 4 });
    expect(missed.groups).toEqual([{ group_id: 10, name: 'Sunday desk', rank: 2 }]);
    expect(posted.groups[0].rank).toBe(1);
  });

  test('previews a Semantle share that has guesses and no time', async () => {
    const paste = [
      'Semantle #1752',
      '✅ 86 Guesses',
      '🔝 Guess #86',
      '🥈 0/1000',
      '💡 0 Hints',
      'semantle.com',
    ].join('\n');
    const preview = await scoreService.preview(4, paste, new Date('2026-11-16T15:00:00.000Z'));
    expect(preview).toMatchObject({
      puzzle_number: 1752,
      score: null,
      guesses: 86,
      solved: true,
      duration_seconds: null,
      hints: 0,
    });
    expect(preview.game.slug).toBe('semantle');
    expect(preview.game.guess_cap).toBeNull();
    expect(scores).toHaveLength(0);
  });

  test('skips publication when no groups are selected', async () => {
    const posted = await scoreService.confirm(4, krillion.paste, krillion.now, []);
    expect(posted.groups).toEqual([]);
    expect(scores).toHaveLength(1);
    expect(scores[0].score).toBe(355);
    expect(publications).toHaveLength(0);
  });

  test('stores a partner site host as the score source', async () => {
    const posted = await scoreService.confirm(8, krillion.paste, krillion.now, [], 'UTC', undefined, { source: 'localhost:4173' });
    expect(posted.source).toBe('localhost:4173');
    expect(scores[0].source).toBe('localhost:4173');
  });

  test('stores a caption with the score and rejects one that is too long', async () => {
    const posted = await scoreService.confirm(4, krillion.paste, krillion.now, [], 'UTC', undefined, { caption: '  sharp  ' });
    expect(posted.caption).toBe('sharp');
    expect(scores[0].caption).toBe('sharp');
    await expect(
      scoreService.confirm(8, krillion.paste, krillion.now, [], 'UTC', undefined, { caption: 'x'.repeat(281) })
    ).rejects.toMatchObject({ status: 400, message: 'Caption is too long' });
  });

  test('publishes only the groups that were checked', async () => {
    const posted = await scoreService.confirm(4, krillion.paste, krillion.now, [10]);
    expect(posted.groups.map((group) => group.group_id)).toEqual([10]);
    expect(publications.map((row) => row.group_id)).toEqual([10]);
  });

  test('rejects nonsense and an empty paste without writing', async () => {
    await expect(scoreService.preview(4, 'hello desk')).rejects.toMatchObject({
      status: 400,
      message: 'Unrecognized result',
    });
    await expect(scoreService.confirm(4, '   ')).rejects.toMatchObject({
      status: 400,
      message: 'Paste a result',
    });
    expect(scores).toHaveLength(0);
    expect(query).not.toHaveBeenCalled();
  });

  test('stores an uploaded picture and rejects any other address', async () => {
    const posted = await scoreService.confirm(4, krillion.paste, krillion.now, [], 'UTC', '/uploads/desk.png');
    expect(posted.image_url).toBe('/uploads/desk.png');
    expect(posted.score_id).toBe(1);
    expect(scores[0].image_url).toBe('/uploads/desk.png');
    await expect(
      scoreService.confirm(8, 'Krillion #74 🦐\n200\n', krillion.now, [], 'UTC', 'https://evil.example/pic.png')
    ).rejects.toMatchObject({ status: 400, message: 'Picture is not valid' });
    expect(scores).toHaveLength(1);
  });

  test('still saves a personal score when no group tracks the game', async () => {
    enabled[10].delete('krillion');
    enabled[11].delete('krillion');
    const posted = await scoreService.confirm(4, krillion.paste, krillion.now);
    expect(posted.groups).toEqual([]);
    expect(scores).toHaveLength(1);
    expect(scores[0].score).toBe(355);
    expect(publications).toHaveLength(0);
    enabled[10].add('krillion');
    enabled[11].add('krillion');
  });

  test('ranks an unpublished score on the global board from the game epoch', async () => {
    const rows = [
      {
        group_id: 0,
        slug: 'map-tap',
        name: 'Map Tap',
        sort_direction: 'higher',
        rank_basis: 'score',
        guess_cap: null,
        board: 'daily',
        min_entries: null,
        score_id: 1,
        user_id: 4,
        puzzle_number: 2,
        score: 300,
        guesses: null,
        solved: true,
        snippet: '',
        handle: 'ada',
        display_name: 'Ada',
        portrait_url: null,
        played_on: '2024-06-23',
        updated_at: '2024-06-23T12:00:00.000Z',
        today_on: '2024-06-23',
        game_on: '2024-06-21',
        group_on: '2024-06-21',
        logged_today: true,
        logged_this_week: true,
      },
      {
        group_id: 0,
        slug: 'map-tap',
        name: 'Map Tap',
        sort_direction: 'higher',
        rank_basis: 'score',
        guess_cap: null,
        board: 'daily',
        min_entries: null,
        score_id: 2,
        user_id: 8,
        puzzle_number: 0,
        score: 100,
        guesses: null,
        solved: true,
        snippet: '',
        handle: 'bea',
        display_name: 'Bea',
        portrait_url: null,
        played_on: '2024-06-21',
        updated_at: '2024-06-21T12:00:00.000Z',
        today_on: '2024-06-23',
        game_on: '2024-06-21',
        group_on: '2024-06-21',
        logged_today: false,
        logged_this_week: true,
      },
      {
        group_id: 0,
        slug: 'map-tap',
        name: 'Map Tap',
        sort_direction: 'higher',
        rank_basis: 'score',
        guess_cap: null,
        board: 'daily',
        min_entries: null,
        score_id: 3,
        user_id: 8,
        puzzle_number: 1,
        score: 100,
        guesses: null,
        solved: true,
        snippet: '',
        handle: 'bea',
        display_name: 'Bea',
        portrait_url: null,
        played_on: '2024-06-22',
        updated_at: '2024-06-22T12:00:00.000Z',
        today_on: '2024-06-23',
        game_on: '2024-06-21',
        group_on: '2024-06-21',
        logged_today: false,
        logged_this_week: true,
      },
      {
        group_id: 0,
        slug: 'map-tap',
        name: 'Map Tap',
        sort_direction: 'higher',
        rank_basis: 'score',
        guess_cap: null,
        board: 'daily',
        min_entries: null,
        score_id: 4,
        user_id: 8,
        puzzle_number: 2,
        score: 100,
        guesses: null,
        solved: true,
        snippet: '',
        handle: 'bea',
        display_name: 'Bea',
        portrait_url: null,
        played_on: '2024-06-23',
        updated_at: '2024-06-23T12:00:00.000Z',
        today_on: '2024-06-23',
        game_on: '2024-06-21',
        group_on: '2024-06-21',
        logged_today: true,
        logged_this_week: true,
      },
      {
        group_id: 0,
        slug: 'map-tap',
        name: 'Map Tap',
        sort_direction: 'higher',
        rank_basis: 'score',
        guess_cap: null,
        board: 'daily',
        min_entries: null,
        score_id: 9,
        user_id: 9,
        puzzle_number: 2,
        score: 50,
        guesses: null,
        solved: true,
        snippet: '',
        handle: 'cy',
        display_name: 'Cy',
        portrait_url: null,
        played_on: '2024-06-23',
        updated_at: '2024-06-23T12:00:00.000Z',
        today_on: '2024-06-23',
        game_on: '2024-06-21',
        group_on: '2024-06-21',
        logged_today: true,
        logged_this_week: true,
      },
    ];
    let hiddenFor = null;
    query.mockImplementation(async (sql, params) => {
      if (sql === blockQueries.hiddenIds) {
        const other = hiddenFor?.[Number(params[0])];
        return { rows: other ? [{ user_id: other }] : [] };
      }
      if (sql !== scoreQueries.listGlobalRows && sql !== require('../../server/queries/profileQueries').listUserGames) {
        throw new Error('unexpected sql');
      }
      if (sql !== scoreQueries.listGlobalRows) return { rows: [] };
      const ids = params[1];
      return { rows: rows.filter((row) => !ids || ids.map(Number).includes(Number(row.user_id))) };
    });

    const standings = await scoreService.globalBoard(4, 'Not/AZone', null, null);
    expect(query).toHaveBeenCalledWith(scoreQueries.listGlobalRows, ['UTC', null]);
    const mine = standings.standings(0).find((row) => row.slug === 'map-tap');
    expect(mine.all_time_multiplier).toBe(33.3);
    const game = { slug: 'map-tap', name: 'Map Tap', enabled: true, rank_basis: 'score', board: 'daily' };
    const full = standings.board(0, game);
    expect(full.daily_entries.map((entry) => entry.user_id)).toEqual(expect.arrayContaining([4]));
    expect(full.all_time_leaderboard.find((entry) => entry.user_id === 8).multiplier).toBe(100);

    const friends = await scoreService.globalBoard(4, 'UTC', [4, 8], null);
    expect(query).toHaveBeenCalledWith(scoreQueries.listGlobalRows, ['UTC', [4, 8]]);
    const friendBoard = friends.board(0, game);
    expect(friendBoard.daily_entries.map((entry) => entry.user_id)).not.toContain(9);

    hiddenFor = { 4: 8, 8: 4 };
    const blocked = await scoreService.globalBoard(4, 'UTC', null, null);
    const blockedIds = blocked.board(0, game).all_time_leaderboard.map((entry) => entry.user_id);
    expect(blockedIds).not.toContain(8);
    expect(blockedIds).toContain(4);
    const reverse = await scoreService.globalBoard(8, 'UTC', null, null);
    const reverseIds = reverse.board(0, game).all_time_leaderboard.map((entry) => entry.user_id);
    expect(reverseIds).not.toContain(4);
    expect(reverseIds).toContain(8);

    const card = await scoreService.recap(4, 'UTC', 'today');
    expect(card.games).toEqual([
      expect.objectContaining({ slug: 'map-tap', name: 'Map Tap', line: '300' }),
    ]);
    expect(card.games[0].line).toContain('300');
  });

  test('previews a guest paste without groups and imports it once', async () => {
    const pushService = require('../../server/services/pushService');
    const preview = await scoreService.preview(null, krillion.paste, krillion.now);
    expect(preview.groups).toEqual([]);
    expect(preview.played_on).toEqual(expect.any(String));
    expect(scores).toHaveLength(0);

    pushService.notifyScore.mockClear();
    const imported = await scoreService.importPastes(4, [krillion.paste, krillion.paste, ''], 'UTC', krillion.now);
    expect(imported.saved).toBe(1);
    expect(imported.skipped).toBe(2);
    expect(imported.score_ids).toHaveLength(1);
    expect(imported.score_ids[0]).toBe(scores[0].score_id);
    expect(scores).toHaveLength(1);
    expect(pushService.notifyScore).not.toHaveBeenCalled();
  });

  test('keeps Songless genres on one score and does not change a genre already filed', async () => {
    const trophyService = require('../../server/services/trophyService');
    const songless = fixtures.find((fixture) => fixture.slug === 'songless');
    const now = new Date('2026-12-06T15:00:00.000Z');
    const posted = await scoreService.confirm(4, songless.paste, now);
    expect(posted.updated).toBe(false);
    expect(posted.category).toBe('top-hits');
    expect(scores).toHaveLength(1);
    expect(scores[0].genres).toEqual([
      expect.objectContaining({ category: 'top-hits', score: 0.1 }),
    ]);
    expect(trophyService.evaluateAfterScore).toHaveBeenCalledTimes(1);

    const added = await scoreService.confirm(
      4,
      'I found the Pop song in 2 seconds [Songless #464]',
      now
    );
    expect(added.updated).toBe(true);
    expect(added.score_id).toBe(posted.score_id);
    expect(scores).toHaveLength(1);
    expect(scores[0].genres.map((genre) => genre.category)).toEqual(['top-hits', 'pop']);
    expect(scores[0].genres[0].score).toBe(0.1);
    expect(scores[0].genres[1].score).toBe(2);
    expect(trophyService.evaluateAfterScore).toHaveBeenCalledTimes(2);

    await expect(scoreService.confirm(
      4,
      'I found the Top Hits song in 8 seconds [Songless #464]',
      now
    )).rejects.toMatchObject({
      status: 409,
      message: "you've already uploaded this score",
    });
    expect(scores[0].genres[0].score).toBe(0.1);
    expect(scores).toHaveLength(1);
  });
});

describe('usualToday', () => {
  const profileQueries = require('../../server/queries/profileQueries');
  const groupQueries = require('../../server/queries/groupQueries');

  const usualRow = (extra) => ({
    slug: 'map-tap',
    name: 'Map Tap',
    rank_basis: 'score',
    guess_cap: null,
    sort_direction: 'higher',
    sort_order: 1,
    score: 874,
    guesses: null,
    solved: true,
    genres: [],
    today: '2026-12-29',
    prior_played: 10,
    usual_score: 802,
    usual_guesses: null,
    best_score: 900,
    best_guesses: null,
    ...extra,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    isDbHealthy.mockReturnValue(true);
    query.mockImplementation(async (sql) => {
      if (sql === scoreQueries.listUsualToday) return { rows: [] };
      if (sql === profileQueries.listUserGames) return { rows: [] };
      if (sql === groupQueries.listGames) return { rows: [] };
      return { rows: [] };
    });
  });

  test('compares today with the prior usual and marks a personal best', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === scoreQueries.listUsualToday) {
        return {
          rows: [
            usualRow({ score: 874, usual_score: 802, best_score: 860 }),
            usualRow({
              slug: 'wordle',
              name: 'Wordle',
              rank_basis: 'guesses',
              guess_cap: 6,
              sort_direction: 'lower',
              score: null,
              guesses: 4,
              usual_score: null,
              usual_guesses: 4.5,
              best_score: null,
              best_guesses: 3,
            }),
            usualRow({
              slug: 'redactle',
              name: 'Redactle',
              rank_basis: 'guesses',
              guess_cap: null,
              sort_direction: 'lower',
              score: null,
              guesses: 2,
              usual_guesses: 47,
              best_guesses: 8,
            }),
          ],
        };
      }
      return { rows: [] };
    });
    const payload = await scoreService.usualToday(4, 'UTC');
    expect(payload.on).toBe('2026-12-29');
    expect(payload.games[0]).toEqual(expect.objectContaining({
      slug: 'map-tap',
      outcome: 'better',
      usual: 802,
      delta: 72,
      personal_best: true,
    }));
    expect(payload.games[1]).toEqual(expect.objectContaining({
      slug: 'wordle',
      outcome: 'better',
      usual: 4.5,
      delta: 0.5,
      personal_best: false,
    }));
    expect(payload.games[2]).toEqual(expect.objectContaining({
      slug: 'redactle',
      outcome: 'better',
      personal_best: true,
    }));
  });

  test('marks a first filing, an even day, a worse lower score, and an unsolved guess game', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === scoreQueries.listUsualToday) {
        return {
          rows: [
            usualRow({ prior_played: 0, usual_score: null, best_score: null }),
            usualRow({
              slug: 'krillion',
              name: 'Krillion',
              score: 300,
              usual_score: 300,
              best_score: 300,
            }),
            usualRow({
              slug: 'fermi',
              name: 'Fermi',
              sort_direction: 'lower',
              score: 4,
              usual_score: 2,
              best_score: 1.2,
            }),
            usualRow({
              slug: 'wordle',
              name: 'Wordle',
              rank_basis: 'guesses',
              guess_cap: 6,
              sort_direction: 'lower',
              score: null,
              guesses: null,
              solved: false,
              usual_guesses: 4.5,
              best_guesses: 3,
            }),
            usualRow({
              slug: 'songless',
              name: 'Songless',
              sort_direction: 'lower',
              score: 0.1,
              genres: [{ category: 'top-hits', score: 0.1 }],
              usual_score: 2.5,
              best_score: 0.5,
            }),
          ],
        };
      }
      return { rows: [] };
    });
    const payload = await scoreService.usualToday(4, 'UTC');
    expect(payload.games.find((game) => game.slug === 'map-tap').outcome).toBe('first');
    expect(payload.games.find((game) => game.slug === 'krillion')).toEqual(expect.objectContaining({
      outcome: 'even',
      personal_best: false,
    }));
    expect(payload.games.find((game) => game.slug === 'fermi').outcome).toBe('worse');
    expect(payload.games.find((game) => game.slug === 'wordle')).toEqual(expect.objectContaining({
      outcome: 'worse',
      bar: 1,
      solved: false,
    }));
  });

  test('marks an unsolved Travle miss as worse than usual', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === scoreQueries.listUsualToday) {
        return {
          rows: [
            usualRow({
              slug: 'travle',
              name: 'Travle',
              sort_direction: 'lower',
              score: null,
              solved: false,
              usual_score: 1.5,
              best_score: 0,
            }),
          ],
        };
      }
      return { rows: [] };
    });
    const payload = await scoreService.usualToday(4, 'UTC');
    expect(payload.games[0]).toEqual(expect.objectContaining({
      slug: 'travle',
      outcome: 'worse',
      bar: 1,
      solved: false,
    }));
  });
});
