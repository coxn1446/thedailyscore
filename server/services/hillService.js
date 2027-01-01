const { isDbHealthy, query } = require('../db');
const hillQueries = require('../queries/hillQueries');
const groupQueries = require('../queries/groupQueries');
const profileQueries = require('../queries/profileQueries');
const friendService = require('./friendService');
const { slugOrder, sortWith } = require('./gameOrder');
const { songless } = require('../parsers');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const HINT_GAMES = new Set(['redactle', 'semantle']);
const GIVE_UP_RANK = 10000;
const MISS_GUESSES = 7;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const safeZone = (zone) => {
  const name = typeof zone === 'string' && zone.trim() ? zone.trim() : 'UTC';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: name }).format(new Date());
    return name;
  } catch {
    return 'UTC';
  }
};

const isoDay = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

const isoInZone = (now, timeZone) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
};

const addIsoDays = (iso, days) => {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
};

const isSolvedGuess = (row) => {
  if (row.solved === false || row.solved === 'f') return false;
  return row.guesses != null && !Number.isNaN(Number(row.guesses));
};

const missGuesses = (row) => {
  const cap = Number(row?.guess_cap);
  if (Number.isInteger(cap) && cap > 0) return cap + 1;
  return MISS_GUESSES;
};

const entryValue = (row) => {
  if (row.rank_basis === 'guesses') {
    if (HINT_GAMES.has(row.slug) && !isSolvedGuess(row)) return GIVE_UP_RANK;
    if (row.guesses != null && !Number.isNaN(Number(row.guesses))) return Number(row.guesses);
    if (row.solved === false || row.solved === 'f') return missGuesses(row);
    return null;
  }
  if (row.solved === false || row.solved === 'f') return null;
  if (row.score == null || Number.isNaN(Number(row.score))) return null;
  return Number(row.score);
};

const directionOf = (row) => (
  row.sort_direction === 'lower' || row.rank_basis === 'guesses' ? 'lower' : 'higher'
);

const betterPlayer = (current, next, direction) => {
  if (!current) return next;
  if (next.value !== current.value) {
    return direction === 'lower'
      ? (next.value < current.value ? next : current)
      : (next.value > current.value ? next : current);
  }
  const nextFiled = next.genres_filed == null ? null : Number(next.genres_filed);
  const currentFiled = current.genres_filed == null ? null : Number(current.genres_filed);
  if (nextFiled != null && currentFiled != null && nextFiled !== currentFiled) {
    return nextFiled > currentFiled ? next : current;
  }
  return Number(next.score_id) < Number(current.score_id) ? next : current;
};

const collapseSongless = (row) => {
  if (row.slug !== 'songless') return row;
  const tally = songless.tallyRow(row);
  return {
    ...row,
    score: tally.points,
    genres_filed: tally.filed,
    rank_basis: 'score',
    sort_direction: 'lower',
  };
};

const eligible = (row) => {
  if (!HINT_GAMES.has(row.slug)) return true;
  const hints = row.hints == null || Number.isNaN(Number(row.hints)) ? 0 : Number(row.hints);
  return hints === 0;
};

const rankDay = (rows) => {
  if (!rows.length) return [];
  const direction = directionOf(rows[0]);
  const byUser = new Map();
  for (const row of rows) {
    const value = entryValue(row);
    if (value == null) continue;
    const candidate = { ...row, value };
    const key = Number(row.user_id);
    byUser.set(key, betterPlayer(byUser.get(key), candidate, direction));
  }
  const players = [...byUser.values()].sort((a, b) => {
    if (a.value !== b.value) return direction === 'lower' ? a.value - b.value : b.value - a.value;
    const aFiled = a.genres_filed == null ? null : Number(a.genres_filed);
    const bFiled = b.genres_filed == null ? null : Number(b.genres_filed);
    if (aFiled != null && bFiled != null && aFiled !== bFiled) return bFiled - aFiled;
    return Number(a.score_id) - Number(b.score_id);
  });
  let rank = 0;
  let seen = 0;
  let last = null;
  return players.map((player) => {
    seen += 1;
    const shares = last
      && player.value === last.value
      && player.genres_filed == null
      && last.genres_filed == null;
    if (!shares) rank = seen;
    last = player;
    return { ...player, rank };
  });
};

const uniqueKing = (ranked) => {
  const first = ranked.filter((row) => row.rank === 1);
  return first.length === 1 ? first[0] : null;
};

const kingsByGameDay = (rows) => {
  const grouped = new Map();
  for (const raw of rows || []) {
    if (!eligible(raw)) continue;
    const row = collapseSongless(raw);
    const day = isoDay(row.played_on);
    if (!day || !row.slug) continue;
    const key = `${row.slug}:${day}`;
    const list = grouped.get(key) || [];
    list.push(row);
    grouped.set(key, list);
  }

  const byGame = new Map();
  for (const [key, list] of grouped) {
    const [slug, day] = key.split(':');
    const ranked = rankDay(list);
    if (!ranked.length) continue;
    const game = byGame.get(slug) || {
      slug,
      name: list[0].game_name || list[0].name || slug,
      days: new Map(),
      scored: new Set(),
    };
    game.scored.add(day);
    const king = uniqueKing(ranked);
    if (king) game.days.set(day, king);
    byGame.set(slug, game);
  }
  return byGame;
};

const streakEndingOn = (game, day) => {
  const king = game?.days.get(day);
  if (!king) return null;
  let days = 0;
  let cursor = day;
  while (game.days.get(cursor) && Number(game.days.get(cursor).user_id) === Number(king.user_id)) {
    days += 1;
    cursor = addIsoDays(cursor, -1);
  }
  return {
    days,
    since: addIsoDays(day, 1 - days),
    through: day,
    king,
  };
};

const activeStreak = (game, today) => {
  if (!game || !today) return null;
  let end = today;
  if (!game.scored.has(today)) end = addIsoDays(today, -1);
  else if (!game.days.has(today)) return null;
  return streakEndingOn(game, end);
};

const snappedStreak = (game, today) => {
  if (!game || !today || !game.days.has(today)) return null;
  const king = game.days.get(today);
  const previous = streakEndingOn(game, addIsoDays(today, -1));
  if (!previous || Number(previous.king.user_id) === Number(king.user_id)) return null;
  return { ...previous, snapped_by: king };
};

const presentKing = (game, streak) => ({
  game: { slug: game.slug, name: game.name },
  user: {
    user_id: Number(streak.king.user_id),
    handle: streak.king.handle,
    display_name: streak.king.display_name,
    portrait_url: streak.king.portrait_url || null,
  },
  days: streak.days,
  since: streak.since,
  through: streak.through,
  score_id: Number(streak.king.score_id),
});

const enabledSlugs = async (userId) => {
  const catalog = await query(groupQueries.listGames);
  if (!userId) {
    return {
      slugs: catalog.rows.map((row) => row.slug),
      names: new Map(catalog.rows.map((row) => [row.slug, row.name])),
    };
  }
  const prefs = await query(profileQueries.listUserGames, [userId]);
  const off = new Set(
    prefs.rows
      .filter((row) => row.enabled === false || row.enabled === 'f')
      .map((row) => row.slug)
  );
  const order = prefs.rows.length ? await slugOrder(userId) : catalog.rows.map((row) => row.slug);
  return {
    slugs: order.filter((slug) => !off.has(slug) && catalog.rows.some((row) => row.slug === slug)),
    names: new Map(catalog.rows.map((row) => [row.slug, row.name])),
  };
};

const readScope = async (userId, requested) => {
  if (requested === 'friends') {
    if (!userId) httpError(401, 'Not authenticated');
    return 'friends';
  }
  if (requested === 'global' || requested === 'everyone') return 'everyone';
  if (!userId) return 'everyone';
  const found = await query(hillQueries.findScope, [userId]);
  return found.rows[0]?.feed_scope === 'friends' ? 'friends' : 'everyone';
};

const listKings = (rows, today, order = []) => {
  const byGame = kingsByGameDay(rows);
  const kings = [];
  for (const game of byGame.values()) {
    const streak = activeStreak(game, today);
    if (!streak || streak.days < 2) continue;
    kings.push(presentKing(game, streak));
  }
  const ranked = sortWith(kings, order, (row) => row.game.slug);
  return ranked.sort((a, b) => Number(b.days) - Number(a.days));
};

const list = async (viewer, queryParams = {}) => {
  requireDb();
  const viewerId = viewer?.user_id ? Number(viewer.user_id) : null;
  const timezone = safeZone(viewer?.timezone || queryParams.tz);
  const scope = await readScope(viewerId, queryParams.scope);
  let userIds = null;
  if (scope === 'friends') {
    const friends = await friendService.acceptedIds(viewerId);
    userIds = [viewerId, ...friends];
  }

  const today = isoInZone(new Date(), timezone);
  const [listed, games] = await Promise.all([
    query(hillQueries.listScores, [userIds, viewerId]),
    enabledSlugs(viewerId),
  ]);
  const allowed = new Set(games.slugs);
  const kings = listKings(listed.rows, today, games.slugs).filter((row) => allowed.has(row.game.slug));
  return { scope, today, kings };
};

module.exports = {
  list,
  listKings,
  rankDay,
  activeStreak,
  snappedStreak,
  kingsByGameDay,
};
