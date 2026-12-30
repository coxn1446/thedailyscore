const { isDbHealthy, query } = require('../db');
const groupQueries = require('../queries/groupQueries');
const scoreService = require('./scoreService');
const friendService = require('./friendService');
const { slugOrder, sortWith } = require('./gameOrder');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const ALL_TIME_PAGE = 100;

const offsetOf = (value) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) return 0;
  return n;
};

const pageRows = (rows, offset) => (Array.isArray(rows) ? rows.slice(offset, offset + ALL_TIME_PAGE) : rows);

const pageAllTime = (board, offset) => {
  if (!board) return { board: null, has_more: false, all_time_offset: offset };
  const scores = Array.isArray(board.all_time_scores) ? board.all_time_scores : [];
  const leaders = Array.isArray(board.all_time_leaderboard) ? board.all_time_leaderboard : [];
  const entries = Array.isArray(board.all_time_entries) ? board.all_time_entries : [];
  return {
    board: {
      ...board,
      all_time_scores: pageRows(board.all_time_scores, offset),
      all_time_leaderboard: pageRows(board.all_time_leaderboard, offset),
      all_time_entries: pageRows(board.all_time_entries, offset),
    },
    has_more: scores.length > offset + ALL_TIME_PAGE
      || leaders.length > offset + ALL_TIME_PAGE
      || entries.length > offset + ALL_TIME_PAGE,
    all_time_offset: offset,
  };
};

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const isoDate = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '');

const presentGame = (row) => ({
  game_id: row.game_id,
  slug: row.slug,
  name: row.name,
  sort_direction: row.sort_direction,
  rank_basis: row.rank_basis,
  board: row.board,
  min_entries: row.min_entries == null ? null : Number(row.min_entries),
  guess_cap: row.guess_cap == null ? null : Number(row.guess_cap),
  sort_order: row.sort_order == null ? null : Number(row.sort_order),
  plays: row.plays == null ? 0 : Number(row.plays),
  players: row.players == null ? 0 : Number(row.players),
});

const zoneName = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: value.trim() }).format(new Date());
    return value.trim();
  } catch {
    return '';
  }
};

const popularityCounts = async () => {
  const counts = await query(groupQueries.gamePopularity);
  return new Map(counts.rows.map((row) => [row.slug, row]));
};

const popularityOrder = (catalog, bySlug) => [...catalog]
  .map((game, index) => {
    const row = bySlug.get(game.slug) || {};
    return {
      slug: game.slug,
      players: Number(row.players) || 0,
      plays: Number(row.plays) || 0,
      index,
    };
  })
  .sort((a, b) => b.players - a.players || b.plays - a.plays || a.index - b.index)
  .map((game) => game.slug);

const catalogGames = async (user) => {
  const catalog = await query(groupQueries.listGames);
  const counts = await popularityCounts();
  let off = new Set();
  let customized = false;
  if (user?.user_id) {
    const prefs = await query(require('../queries/profileQueries').listUserGames, [user.user_id]);
    customized = prefs.rows.length > 0;
    off = new Set(
      prefs.rows
        .filter((row) => row.enabled === false || row.enabled === 'f')
        .map((row) => row.slug)
    );
  }
  const order = customized ? await slugOrder(user.user_id) : popularityOrder(catalog.rows, counts);
  return sortWith(catalog.rows, order, (row) => row.slug).map((row) => {
    const count = counts.get(row.slug) || {};
    return {
      ...row,
      playing: !off.has(row.slug),
      plays: Number(count.plays) || 0,
      players: Number(count.players) || 0,
    };
  });
};

const popularityOf = (games) => games.map((row) => ({
  slug: row.slug,
  plays: Number(row.plays) || 0,
  players: Number(row.players) || 0,
}));

const hintMode = (input, slug) => {
  if (slug !== 'redactle' && slug !== 'semantle') return 'none';
  return input.hints === 'used' ? 'used' : 'none';
};

const categoryMode = (input, slug) => {
  if (slug !== 'songless') return null;
  const { songless } = require('../parsers');
  const raw = typeof input.category === 'string' ? input.category.trim().toLowerCase() : '';
  if (!raw || raw === songless.podiumCategory) return songless.podiumCategory;
  return songless.ids.has(raw) ? raw : songless.podiumCategory;
};

const board = async (user, input = {}) => {
  requireDb();
  const scope = input.scope === 'friends' ? 'friends' : 'global';
  if (scope === 'friends' && !user?.user_id) httpError(401, 'Not authenticated');
  const slug = typeof input.game === 'string' ? input.game.trim().toLowerCase() : '';
  const from = isoDate(input.from);
  const to = isoDate(input.to) || from;
  const range = from ? { from, to } : null;
  let userIds = null;
  if (scope === 'friends') {
    const ids = await friendService.acceptedIds(user.user_id);
    userIds = [Number(user.user_id), ...ids];
  }
  const catalog = await catalogGames(user);
  const game = catalog.find((row) => row.slug === slug) || null;
  const games = catalog.filter((row) => row.playing !== false || row.slug === slug);
  const order = games.map((row) => row.slug);
  const timezone = zoneName(user?.timezone) || zoneName(input.tz) || 'UTC';
  const hints = hintMode(input, slug);
  const category = categoryMode(input, slug);
  const standings = await scoreService.globalBoard(
    user?.user_id || null,
    timezone,
    userIds,
    range,
    hints,
    category || undefined
  );
  const offset = offsetOf(input.offset);
  const fullBoard = game
    ? standings.board(0, { ...presentGame(game), enabled: game.playing !== false })
    : null;
  const paged = pageAllTime(fullBoard, offset);
  return {
    scope,
    hints: slug === 'redactle' || slug === 'semantle' ? hints : null,
    category: slug === 'songless' ? category : null,
    games: games.map(presentGame),
    popularity: popularityOf(catalog),
    standings: sortWith(standings.standings(0), order, (row) => row.slug)
      .filter((row) => order.includes(row.slug)),
    board: paged.board,
    has_more: paged.has_more,
    all_time_offset: paged.all_time_offset,
  };
};

const ranksOf = (row) => ({
  today: row?.daily_rank ?? null,
  week: row?.weekly_rank ?? null,
  all: row?.all_time_rank ?? null,
});

const playersOf = (row) => ({
  today: row?.players_today ?? 0,
  week: row?.players_week ?? 0,
  all: row?.players_all ?? 0,
});

const emptyLeaders = () => ({ today: [], week: [], all: [] });

const leadersOf = (row) => ({
  today: row?.leaders_today || [],
  week: row?.leaders_week || [],
  all: row?.leaders_all || [],
});

const mineOf = (row) => ({
  today: row?.mine_today || null,
  week: row?.mine_week || null,
  all: row?.mine_all || null,
});

const scopeBundle = (row) => ({
  ranks: ranksOf(row),
  players: playersOf(row),
  leaders: row ? leadersOf(row) : emptyLeaders(),
  mine: mineOf(row),
});

const songlessStanding = (pack, category) => {
  if (!pack) return null;
  const built = category === 'all' ? pack.main : pack.songlessBoards?.[category];
  return built?.standings(0).find((row) => row.slug === 'songless') || null;
};

const glance = async (user, input = {}) => {
  requireDb();
  const { songless } = require('../parsers');
  const games = await catalogGames(user);
  const timezone = zoneName(user?.timezone) || zoneName(input.tz) || 'UTC';
  const globalPack = await scoreService.glancePack(user?.user_id || null, timezone, null);
  const globalBySlug = new Map(
    globalPack.main.standings(0).map((row) => [row.slug, row])
  );
  let friendsPack = null;
  if (user?.user_id) {
    const ids = await friendService.acceptedIds(user.user_id);
    friendsPack = await scoreService.glancePack(
      user.user_id,
      timezone,
      [Number(user.user_id), ...ids]
    );
  }
  const friendsBySlug = friendsPack
    ? new Map(friendsPack.main.standings(0).map((row) => [row.slug, row]))
    : null;
  const views = [songless.podiumCategory, ...songless.categories.map((category) => category.id)];
  return {
    games: games.map(presentGame),
    popularity: popularityOf(games),
    rows: games.map((game) => {
      const presented = presentGame(game);
      const global = globalBySlug.get(game.slug) || null;
      const friends = friendsBySlug ? (friendsBySlug.get(game.slug) || null) : null;
      return {
        slug: game.slug,
        name: game.name,
        enabled: game.playing !== false,
        rank_basis: presented.rank_basis,
        guess_cap: presented.guess_cap,
        plays: presented.plays,
        players: playersOf(global),
        global_rank: ranksOf(global),
        friends_rank: friendsBySlug ? ranksOf(friends) : null,
        global: scopeBundle(global),
        friends: friendsBySlug ? scopeBundle(friends) : null,
        ...(game.slug === 'songless' ? {
          boards: Object.fromEntries(views.map((id) => [id, {
            global: scopeBundle(songlessStanding(globalPack, id)),
            friends: friendsPack ? scopeBundle(songlessStanding(friendsPack, id)) : null,
          }])),
        } : {}),
      };
    }),
  };
};

module.exports = { board, glance };
