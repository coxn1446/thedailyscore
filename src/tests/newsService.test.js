jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

jest.mock('../../server/services/friendService', () => ({
  acceptedIds: jest.fn(async () => [8]),
}));

jest.mock('../../server/services/tiktokService', () => ({
  refreshIfStale: jest.fn(async () => {}),
}));

const { query } = require('../../server/db');
const newsQueries = require('../../server/queries/newsQueries');
const tiktokQueries = require('../../server/queries/tiktokQueries');
const trophyQueries = require('../../server/queries/trophyQueries');
const newsStoryQueries = require('../../server/queries/newsStoryQueries');
const productUpdateQueries = require('../../server/queries/productUpdateQueries');
const newsTopQueries = require('../../server/queries/newsTopQueries');

const extraNewsSql = (sql) => {
  if (sql === productUpdateQueries.listRecent) return { rows: [] };
  if (sql === newsQueries.listScoreEngagement) return { rows: [] };
  if (sql === newsStoryQueries.upsertStory) return { rows: [{}] };
  if (sql === newsStoryQueries.listEngagement) return { rows: [] };
  if (sql === newsTopQueries.claimNotice) return { rows: [] };
  return null;
};
const newsService = require('../../server/services/newsService');
const hillService = require('../../server/services/hillService');
const tiktokService = require('../../server/services/tiktokService');

const today = '2026-12-29';

const score = (extra = {}) => ({
  score_id: 11,
  user_id: 4,
  game_id: 2,
  puzzle_number: 74,
  snippet: '355',
  score: 355,
  guesses: null,
  solved: true,
  hints: 0,
  category: '',
  genres: [],
  played_on: today,
  created_at: '2026-12-29T18:00:00.000Z',
  handle: 'ada',
  display_name: 'Ada',
  portrait_url: null,
  timezone: 'UTC',
  slug: 'krillion',
  game_name: 'Krillion',
  rank_basis: 'score',
  sort_direction: 'higher',
  guess_cap: null,
  ...extra,
});

describe('newsService', () => {
  test('names a personal all-time best as a Top Story', () => {
    const row = score();
    const story = newsService.detectForScore({
      row,
      history: [score({ score_id: 2, score: 200, played_on: '2026-12-20' }), row],
      scopeScores: [row, score({ score_id: 9, user_id: 8, score: 400 })],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    });
    expect(story.kind).toBe('personal_best');
    expect(story.headline).toBe('Ada just broke their all-time Krillion record');
  });

  test('keeps a week best as a Regular Story when it is not an all-time best', () => {
    const row = score({ score: 300 });
    const story = newsService.detectForScore({
      row,
      history: [
        score({ score_id: 2, score: 400, played_on: '2026-12-01' }),
        score({ score_id: 3, score: 250, played_on: '2026-12-28' }),
        row,
      ],
      scopeScores: [row, score({ score_id: 9, user_id: 8, score: 400 })],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    });
    expect(story.kind).toBe('week_best');
    expect(story.headline).toBe('Ada just submitted their best Krillion for the week');
  });

  test('treats seven days of one game as a Regular Story', () => {
    const row = score({ score: 100 });
    const days = new Set(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', today]);
    const story = newsService.detectForScore({
      row,
      history: [row],
      scopeScores: [row, score({ score_id: 9, user_id: 8, score: 400 })],
      filedDays: days,
      trophies: [],
      viewerToday: today,
    });
    expect(story.kind).toBe('streak_7');
    expect(story.headline).toBe('Ada played Krillion 7 days in a row');
  });

  test('leaves a games-in-a-day story off any one game', () => {
    const row = score({ score: 100 });
    const story = newsService.detectForScore({
      row,
      history: [score({ score_id: 2, score: 400, played_on: '2026-12-20' }), row],
      scopeScores: [row, score({ score_id: 9, user_id: 8, score: 400 })],
      filedDays: new Set([today]),
      trophies: [{ trophy_id: 'day_games_silver' }],
      viewerToday: today,
    });
    expect(story.kind).toBe('day_games_silver');
    expect(story.headline).toBe('Ada filed 5 games today');
    expect(story.game).toBeNull();
  });

  const reignRows = (days) => {
    const rows = [
      score({
        score_id: 2,
        score: 400,
        played_on: '2026-12-01',
        created_at: '2026-12-01T12:00:00.000Z',
      }),
    ];
    for (let i = days; i >= 1; i -= 1) {
      const day = `2026-12-${String(29 - i).padStart(2, '0')}`;
      rows.push(score({
        score_id: 100 + i,
        user_id: 8,
        handle: 'bea',
        display_name: 'Bea',
        score: 300,
        played_on: day,
        created_at: `${day}T12:00:00.000Z`,
      }));
    }
    rows.push(score({
      score_id: 11,
      score: 350,
      played_on: today,
      created_at: '2026-12-29T18:00:00.000Z',
    }));
    return rows;
  };

  test('files a snapped 5-day winning streak as a Regular Story', () => {
    const rows = reignRows(5);
    const row = rows[rows.length - 1];
    const story = newsService.detectForScore({
      row,
      history: [rows[0], row],
      scopeScores: rows,
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
      hillGames: hillService.kingsByGameDay(rows),
    });
    expect(story.kind).toBe('hill_snap_5');
    expect(newsService.REGULAR_KINDS).toContain('hill_snap_5');
    expect(story.headline).toBe("Ada snapped Bea's 5-day Krillion winning streak");
  });

  test('files a snapped 10-day winning streak as a potential Top Story', () => {
    const rows = reignRows(10);
    const row = rows[rows.length - 1];
    const story = newsService.detectForScore({
      row,
      history: [rows[0], row],
      scopeScores: rows,
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
      hillGames: hillService.kingsByGameDay(rows),
    });
    expect(story.kind).toBe('hill_snap_10');
    expect(newsService.TOP_KINDS).toContain('hill_snap_10');
    expect(story.headline).toBe("Ada snapped Bea's 10-day Krillion winning streak");
  });

  test('leaves a snapped 4-day winning streak off News unless another story fires', () => {
    const rows = reignRows(4);
    const row = rows[rows.length - 1];
    expect(newsService.detectForScore({
      row,
      history: [rows[0], row],
      scopeScores: rows,
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
      hillGames: hillService.kingsByGameDay(rows),
    })).toBeNull();
  });

  test('skips ties, give-ups, and ordinary posts', () => {
    const row = score({ score: 200 });
    expect(newsService.detectForScore({
      row,
      history: [score({ score_id: 2, score: 200, played_on: '2026-12-20' }), row],
      scopeScores: [row, score({ score_id: 9, user_id: 8, score: 200 })],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    })).toBeNull();

    expect(newsService.detectForScore({
      row: score({ slug: 'wordle', rank_basis: 'guesses', sort_direction: 'lower', guesses: null, solved: false, score: null }),
      history: [],
      scopeScores: [],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    })).toBeNull();
  });

  test('picks the strongest story as Top Story and fills the carousel', () => {
    const edition = newsService.pickEdition([
      { id: '2:week_best', kind: 'week_best', created_at: '2026-12-29T19:00:00.000Z' },
      { id: '1:personal_best', kind: 'personal_best', created_at: '2026-12-29T18:00:00.000Z' },
      { id: '4:hill_snap_10', kind: 'hill_snap_10', created_at: '2026-12-29T16:00:00.000Z' },
      { id: '5:hill_snap_5', kind: 'hill_snap_5', created_at: '2026-12-29T15:00:00.000Z' },
      { id: '3:streak_7', kind: 'streak_7', created_at: '2026-12-29T17:00:00.000Z' },
    ]);
    expect(edition.top.kind).toBe('personal_best');
    expect(edition.stories.map((story) => story.kind)).toEqual(['week_best', 'streak_7', 'hill_snap_10', 'hill_snap_5']);
  });

  test('falls back to a Regular Story and stays quiet when nothing notable happened', () => {
    expect(newsService.pickEdition([
      { id: '2:week_best', kind: 'week_best', created_at: '2026-12-29T19:00:00.000Z' },
    ]).top.kind).toBe('week_best');
    expect(newsService.pickEdition([])).toEqual({ top: null, stories: [] });
  });

  test('lists today from the database for the current scope', async () => {
    const row = score();
    query.mockImplementation(async (sql) => {
      if (sql === newsQueries.findScope) return { rows: [{ feed_scope: 'everyone' }] };
      if (sql === newsQueries.listFiledToday) return { rows: [row] };
      if (sql === newsQueries.listScopeScores) {
        return { rows: [row, score({ score_id: 2, user_id: 8, score: 200, created_at: '2026-12-20T18:00:00.000Z' })] };
      }
      if (sql === newsQueries.listAuthorGameScores) {
        return { rows: [row, score({ score_id: 3, score: 210, played_on: '2026-12-20' })] };
      }
      if (sql === newsQueries.listGameFiledDays) return { rows: [{ user_id: 4, game_id: 2, filed_on: today }] };
      if (sql === trophyQueries.listForScores) return { rows: [] };
      if (sql === newsQueries.listGamesAddedToday) return { rows: [] };
      if (sql === tiktokQueries.listPostedToday) return { rows: [] };
      const extra = extraNewsSql(sql);
      if (extra) return extra;
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await newsService.list({ user_id: 4, timezone: 'UTC' }, { scope: 'global' });
    expect(payload.scope).toBe('everyone');
    expect(payload.top.kind).toBe('site_record');
    expect(payload.top.headline).toBe("Ada set The Daily Score's all-time Krillion record");
    expect(tiktokService.refreshIfStale).toHaveBeenCalled();
  });

  test('names a friends site record as an all-time friends record', async () => {
    const row = score();
    query.mockImplementation(async (sql) => {
      if (sql === newsQueries.listFiledToday) return { rows: [row] };
      if (sql === newsQueries.listScopeScores) {
        return { rows: [row, score({ score_id: 2, user_id: 8, score: 200, created_at: '2026-12-20T18:00:00.000Z' })] };
      }
      if (sql === newsQueries.listAuthorGameScores) {
        return { rows: [row, score({ score_id: 3, score: 210, played_on: '2026-12-20' })] };
      }
      if (sql === newsQueries.listGameFiledDays) return { rows: [{ user_id: 4, game_id: 2, filed_on: today }] };
      if (sql === trophyQueries.listForScores) return { rows: [] };
      if (sql === newsQueries.listGamesAddedToday) return { rows: [] };
      if (sql === tiktokQueries.listPostedToday) return { rows: [] };
      const extra = extraNewsSql(sql);
      if (extra) return extra;
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await newsService.list({ user_id: 4, timezone: 'UTC' }, { scope: 'friends' });
    expect(payload.top.headline).toBe('Ada set the all-time Krillion record among friends');
  });

  test('files regular stories for a new game and a TikTok when nobody filed today', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === newsQueries.findScope) return { rows: [{ feed_scope: 'everyone' }] };
      if (sql === newsQueries.listFiledToday) return { rows: [] };
      if (sql === newsQueries.listGamesAddedToday) {
        return { rows: [{ slug: 'closest-to-the-pin', name: 'Closest To The Pin', created_at: '2026-12-30T15:00:00.000Z' }] };
      }
      if (sql === tiktokQueries.listPostedToday) {
        return {
          rows: [{
            video_id: '7580000000000000000',
            url: 'https://www.tiktok.com/@thedailyscore.site/video/7580000000000000000',
            title: 'Today on the desk',
            posted_at: '2026-12-30T16:00:00.000Z',
          }],
        };
      }
      const extra = extraNewsSql(sql);
      if (extra) return extra;
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await newsService.list({ user_id: 4, timezone: 'UTC' }, { scope: 'global' });
    expect(payload.top).toBeNull();
    expect(payload.stories).toEqual([
      expect.objectContaining({
        kind: 'new_game',
        headline: 'Closest To The Pin is on The Daily Score',
        href: '/board?game=closest-to-the-pin',
        game: { slug: 'closest-to-the-pin', name: 'Closest To The Pin' },
      }),
      expect.objectContaining({
        kind: 'tiktok',
        headline: 'Today on the desk',
        href: 'https://www.tiktok.com/@thedailyscore.site/video/7580000000000000000',
        game: null,
      }),
    ]);
  });

  test('files a dated Daily Score Update that opens the story page', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === newsQueries.findScope) return { rows: [{ feed_scope: 'everyone' }] };
      if (sql === newsQueries.listFiledToday) return { rows: [] };
      if (sql === newsQueries.listGamesAddedToday) return { rows: [] };
      if (sql === tiktokQueries.listPostedToday) return { rows: [] };
      if (sql === productUpdateQueries.listRecent) {
        return {
          rows: [{
            update_id: 1,
            headline: 'Ship CineNerdle',
            body: 'Ship CineNerdle\nKeep headlines to three lines',
            posted_at: '2026-12-31T17:47:00.000Z',
          }],
        };
      }
      const extra = extraNewsSql(sql);
      if (extra) return extra;
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await newsService.list({ user_id: 4, timezone: 'UTC' }, { scope: 'global' });
    expect(payload.stories[0]).toEqual(expect.objectContaining({
      kind: 'product_update',
      headline: 'Daily Score Update: December 31, 2026',
      href: '/news/update%3A1',
      body: 'Ship CineNerdle\nKeep headlines to three lines',
    }));
  });

  test('keeps site announcements on Friends news', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === newsQueries.listFiledToday) return { rows: [] };
      if (sql === newsQueries.listGamesAddedToday) {
        return { rows: [{ slug: 'paint-swirl', name: 'PaintSwirl', created_at: '2026-12-30T12:00:00.000Z' }] };
      }
      if (sql === tiktokQueries.listPostedToday) return { rows: [] };
      const extra = extraNewsSql(sql);
      if (extra) return extra;
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await newsService.list({ user_id: 4, timezone: 'UTC' }, { scope: 'friends' });
    expect(payload.scope).toBe('friends');
    expect(payload.stories[0].headline).toBe('PaintSwirl is on The Daily Score');
  });

  const songlessGenres = (...scores) => {
    const names = ['top-hits', 'pop', 'rock', 'hip-hop', 'edm'];
    return names.slice(0, scores.length).map((category, index) => ({
      category,
      score: scores[index],
      solved: true,
    }));
  };

  const songlessScore = (extra = {}) => score({
    slug: 'songless',
    game_name: 'Songless',
    game_id: 17,
    rank_basis: 'score',
    sort_direction: 'lower',
    score: 0.1,
    snippet: 'Songless',
    ...extra,
  });

  test('files a perfect Songless only when all five genres total 5 points', () => {
    const perfect = songlessScore({
      genres: songlessGenres(0.1, 0.1, 0.1, 0.1, 0.1),
    });
    const tied = songlessScore({
      score_id: 9,
      user_id: 8,
      handle: 'bea',
      display_name: 'Bea',
      genres: songlessGenres(0.1, 0.1, 0.1, 0.1, 0.1),
    });
    const story = newsService.detectForScore({
      row: perfect,
      history: [perfect],
      scopeScores: [perfect, tied],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    });
    expect(story.kind).toBe('perfect');
    expect(story.headline).toBe('Ada posted a perfect Songless');

    const oneGenre = songlessScore({
      score_id: 12,
      genres: songlessGenres(0.1),
    });
    const betterDesk = songlessScore({
      score_id: 9,
      user_id: 8,
      handle: 'bea',
      display_name: 'Bea',
      genres: songlessGenres(0.1, 0.1, 0.1, 0.1, 0.1),
    });
    expect(newsService.detectForScore({
      row: oneGenre,
      history: [oneGenre],
      scopeScores: [oneGenre, betterDesk],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    })).toBeNull();
  });

  test('ranks Songless news by the point total, not the first clip', () => {
    const ada = songlessScore({
      score: 8,
      genres: songlessGenres(0.1, 0.1, 0.1, 0.1, 0.1),
      created_at: '2026-12-29T18:00:00.000Z',
    });
    const bea = songlessScore({
      score_id: 9,
      user_id: 8,
      handle: 'bea',
      display_name: 'Bea',
      score: 0.1,
      genres: songlessGenres(0.1, 2, 2, 2, 2),
      created_at: '2026-12-29T12:00:00.000Z',
    });
    const priorPerfect = songlessScore({
      score_id: 3,
      user_id: 7,
      handle: 'cam',
      display_name: 'Cam',
      genres: songlessGenres(0.1, 0.1, 0.1, 0.1, 0.1),
      played_on: '2026-12-20',
      created_at: '2026-12-20T18:00:00.000Z',
    });
    const story = newsService.detectForScore({
      row: ada,
      history: [ada],
      scopeScores: [ada, bea, priorPerfect],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    });
    expect(story.kind).toBe('perfect');

    const crownRow = songlessScore({
      score: 2,
      genres: songlessGenres(0.1, 0.5, 0.5, 0.5, 0.5),
      created_at: '2026-12-29T18:00:00.000Z',
    });
    const crown = newsService.detectForScore({
      row: crownRow,
      history: [
        songlessScore({
          score_id: 4,
          genres: songlessGenres(0.1, 0.1, 0.1, 0.1, 0.1),
          played_on: '2026-12-20',
        }),
        crownRow,
      ],
      scopeScores: [crownRow, bea, priorPerfect],
      filedDays: new Set([today]),
      trophies: [],
      viewerToday: today,
    });
    expect(crown.kind).toBe('crown');
    expect(crown.headline).toBe('Ada took first in Songless today');
  });

  test('keeps TikToks and new games for 24 hours', () => {
    expect(tiktokQueries.listPostedToday).toMatch(/INTERVAL '24 hours'/);
    expect(newsQueries.listGamesAddedToday).toMatch(/INTERVAL '24 hours'/);
    expect(productUpdateQueries.listRecent).toMatch(/INTERVAL '24 hours'/);
  });

  test('keeps site announcements on Home when other news fills the carousel', () => {
    const edition = newsService.withAnnouncements(
      {
        top: null,
        stories: Array.from({ length: 8 }, (_, index) => ({
          id: `${index}:week_best`,
          kind: 'week_best',
        })),
      },
      [
        { id: 'tiktok:1', kind: 'tiktok' },
        { id: 'game:cinenerdle', kind: 'new_game' },
        { id: 'update:1', kind: 'product_update' },
      ]
    );
    expect(edition.stories.map((story) => story.id)).toEqual([
      'tiktok:1',
      'game:cinenerdle',
      'update:1',
      '0:week_best',
      '1:week_best',
      '2:week_best',
      '3:week_best',
      '4:week_best',
    ]);
  });

  test('notifies only a Top Story kind', async () => {
    query.mockClear();
    query.mockImplementation(async (sql) => {
      if (sql === newsTopQueries.claimNotice) return { rows: [{ story_id: '1:week_best' }] };
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });
    await expect(newsService.maybeNotifyGlobalTop({
      id: '1:week_best',
      kind: 'week_best',
      headline: 'Ada just submitted their best Eraly for the week',
    })).resolves.toEqual({ notified: 0 });
    expect(query).not.toHaveBeenCalled();
  });

  test('requires a session for friends scope', async () => {
    await expect(newsService.list(null, { scope: 'friends' })).rejects.toMatchObject({
      status: 401,
      message: 'Not authenticated',
    });
  });
});
