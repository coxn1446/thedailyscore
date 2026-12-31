const { isDbHealthy, query } = require('../db');
const streakQueries = require('../queries/streakQueries');
const groupQueries = require('../queries/groupQueries');
const profileQueries = require('../queries/profileQueries');
const friendService = require('./friendService');
const { slugOrder } = require('./gameOrder');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const TOP_LIMIT = 10;
const MIN_DAYS = 2;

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

const filedOn = (row) => {
  if (row.filed_on) return isoDay(row.filed_on);
  if (!row.created_at) return '';
  const at = row.created_at instanceof Date ? row.created_at : new Date(row.created_at);
  if (Number.isNaN(at.getTime())) return '';
  return isoInZone(at, safeZone(row.timezone));
};

const nameOf = (row) => {
  const name = typeof row.display_name === 'string' ? row.display_name.trim() : '';
  if (name) return name;
  return row.handle || '';
};

const streakEndingOn = (days, end) => {
  if (!end || !days.has(end)) return 0;
  let count = 0;
  let cursor = end;
  while (days.has(cursor)) {
    count += 1;
    cursor = addIsoDays(cursor, -1);
  }
  return count;
};

const activeDays = (days, today) => {
  if (!today) return 0;
  if (days.has(today)) return streakEndingOn(days, today);
  return streakEndingOn(days, addIsoDays(today, -1));
};

const presentStreak = (row, days) => ({
  game: { slug: row.slug, name: row.game_name || row.name || row.slug },
  user: {
    user_id: Number(row.user_id),
    handle: row.handle,
    display_name: row.display_name,
    portrait_url: row.portrait_url || null,
  },
  days,
});

const listStreaks = (rows, now = new Date()) => {
  const grouped = new Map();
  for (const row of rows || []) {
    if (!row?.slug || row.user_id == null) continue;
    const day = filedOn(row);
    if (!day) continue;
    const key = `${Number(row.user_id)}:${row.slug}`;
    const current = grouped.get(key) || {
      row,
      days: new Set(),
    };
    current.days.add(day);
    grouped.set(key, current);
  }

  const streaks = [];
  for (const entry of grouped.values()) {
    const today = isoInZone(now, safeZone(entry.row.timezone));
    const days = activeDays(entry.days, today);
    if (days < MIN_DAYS) continue;
    streaks.push(presentStreak(entry.row, days));
  }

  return streaks.sort((a, b) => {
    if (b.days !== a.days) return b.days - a.days;
    const name = nameOf(a.user).localeCompare(nameOf(b.user));
    if (name) return name;
    return String(a.game.slug).localeCompare(String(b.game.slug));
  });
};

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
  const found = await query(streakQueries.findScope, [userId]);
  return found.rows[0]?.feed_scope === 'friends' ? 'friends' : 'everyone';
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
    query(streakQueries.listFiled, [userIds, viewerId]),
    enabledSlugs(viewerId),
  ]);
  const allowed = new Set(games.slugs);
  const streaks = listStreaks(listed.rows)
    .filter((row) => allowed.has(row.game.slug))
    .slice(0, TOP_LIMIT)
    .map((row) => ({
      ...row,
      game: {
        slug: row.game.slug,
        name: games.names.get(row.game.slug) || row.game.name,
      },
    }));
  return { scope, today, streaks };
};

module.exports = {
  list,
  listStreaks,
  TOP_LIMIT,
  MIN_DAYS,
};
