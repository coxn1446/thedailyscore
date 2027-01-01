const { isDbHealthy, query } = require('../db');
const newsQueries = require('../queries/newsQueries');
const tiktokQueries = require('../queries/tiktokQueries');
const trophyQueries = require('../queries/trophyQueries');
const newsTopQueries = require('../queries/newsTopQueries');
const friendService = require('./friendService');
const hillService = require('./hillService');
const tiktokService = require('./tiktokService');
const productUpdateService = require('./productUpdateService');
const newsStoryService = require('./newsStoryService');
const { songless } = require('../parsers');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const CAROUSEL_CAP = 8;

const TOP_KINDS = ['site_record', 'perfect', 'personal_best', 'hill_snap_10', 'crown', 'streak_long'];
const REGULAR_KINDS = [
  'week_best',
  'hill_snap_5',
  'streak_7',
  'podium_gold',
  'podium_silver',
  'podium_bronze',
  'seven_straight',
  'full_desk',
  'day_games_gold',
  'day_games_silver',
  'day_games_bronze',
  'games_played',
  'streak_3',
  'first_game',
];
const KIND_RANK = new Map(
  [...TOP_KINDS, ...REGULAR_KINDS].map((kind, index) => [kind, index])
);

const CEILING = {
  'size-it-up': { basis: 'score', value: 500, direction: 'higher' },
  'time-guesser': { basis: 'score', value: 50000, direction: 'higher' },
  farflung: { basis: 'score', value: 500, direction: 'higher' },
  eraly: { basis: 'score', value: 700, direction: 'higher' },
  'world-warp': { basis: 'score', value: 5, direction: 'higher' },
  medrare: { basis: 'score', value: 1500, direction: 'higher' },
  'closest-to-the-pin': { basis: 'score', value: 300, direction: 'higher' },
  fermi: { basis: 'score', value: 1, direction: 'lower' },
  travle: { basis: 'score', value: 0, direction: 'lower' },
  'paint-swirl': { basis: 'score', value: 300, direction: 'higher' },
  wordle: { basis: 'guesses', value: 1, direction: 'lower' },
  blird: { basis: 'guesses', value: 1, direction: 'lower' },
  glyph: { basis: 'guesses', value: 1, direction: 'lower' },
  globle: { basis: 'guesses', value: 1, direction: 'lower' },
  flagle: { basis: 'guesses', value: 1, direction: 'lower' },
  songless: { basis: 'score', value: 5, direction: 'lower' },
};

const collapseSongless = (row) => {
  if (!row || row.slug !== 'songless') return row;
  const tally = songless.tallyRow(row);
  return {
    ...row,
    score: tally.points,
    genres_filed: tally.filed,
    rank_basis: 'score',
    sort_direction: 'lower',
  };
};

const collapseRows = (rows) => (rows || []).map(collapseSongless);

const VOLUME = new Set([
  'filed_10',
  'filed_100',
  'filed_250',
  'filed_1000',
  'game_filed_10',
  'game_filed_100',
  'game_filed_250',
  'game_filed_1000',
]);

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

const mondayOn = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const delta = weekday === 0 ? 6 : weekday - 1;
  date.setUTCDate(date.getUTCDate() - delta);
  return date.toISOString().slice(0, 10);
};

const comparableValue = (row) => {
  const basis = row.rank_basis === 'guesses' ? 'guesses' : 'score';
  if (basis === 'guesses') {
    if (row.solved === false || row.solved === 'f') return null;
    if (row.guesses == null || Number.isNaN(Number(row.guesses))) return null;
    return Number(row.guesses);
  }
  if (row.score == null || Number.isNaN(Number(row.score))) return null;
  return Number(row.score);
};

const directionOf = (row) => (
  row.sort_direction === 'lower' || row.rank_basis === 'guesses' ? 'lower' : 'higher'
);

const beats = (mine, others, direction) => others.every((row) => {
  const value = comparableValue(row);
  if (value == null) return true;
  return direction === 'lower' ? mine < value : mine > value;
});

const isSolved = (row) => row.solved !== false && row.solved !== 'f';

const isBackfill = (row, viewerToday) => {
  const played = isoDay(row.played_on);
  return Boolean(played) && Boolean(viewerToday) && played !== viewerToday;
};

const streakEnding = (days, today) => {
  if (!today || !days.has(today)) return 0;
  let count = 0;
  let cursor = today;
  while (days.has(cursor)) {
    count += 1;
    cursor = addIsoDays(cursor, -1);
  }
  return count;
};

const displayName = (row) => {
  const name = typeof row.display_name === 'string' ? row.display_name.trim() : '';
  if (name) return name;
  return row.handle ? `@${row.handle}` : 'A reader';
};

const gameName = (row) => row.game_name || row.name || 'that game';

const SITE_KINDS = new Set([
  'seven_straight',
  'full_desk',
  'day_games_gold',
  'day_games_silver',
  'day_games_bronze',
]);

const storyGame = (kind, row, extra = {}) => {
  if (SITE_KINDS.has(kind)) return null;
  if (kind === 'games_played' && !extra.game) return null;
  return {
    slug: row.slug,
    name: gameName(row),
  };
};

const headlineFor = (kind, row, extra = {}) => {
  const who = displayName(row);
  const game = gameName(row);
  if (kind === 'site_record') {
    return extra.scope === 'friends'
      ? `${who} set the all-time ${game} record among friends`
      : `${who} set The Daily Score's all-time ${game} record`;
  }
  if (kind === 'perfect') return `${who} posted a perfect ${game}`;
  if (kind === 'personal_best') return `${who} just broke their all-time ${game} record`;
  if (kind === 'crown') return `${who} took first in ${game} today`;
  if (kind === 'hill_snap_10' || kind === 'hill_snap_5') {
    const held = extra.held_by || 'another reader';
    return `${who} snapped ${held}'s ${extra.days}-day ${game} winning streak`;
  }
  if (kind === 'streak_long') return `${who} played ${game} ${extra.days} days in a row`;
  if (kind === 'week_best') return `${who} just submitted their best ${game} for the week`;
  if (kind === 'streak_7') return `${who} played ${game} 7 days in a row`;
  if (kind === 'podium_gold') return `${who} took gold in ${game} today`;
  if (kind === 'podium_silver') return `${who} took silver in ${game} today`;
  if (kind === 'podium_bronze') return `${who} took bronze in ${game} today`;
  if (kind === 'seven_straight') return `${who} filed seven straight`;
  if (kind === 'full_desk') return `${who} filled the desk`;
  if (kind === 'day_games_gold') return `${who} filed 10 games today`;
  if (kind === 'day_games_silver') return `${who} filed 5 games today`;
  if (kind === 'day_games_bronze') return `${who} filed 3 games today`;
  if (kind === 'games_played') {
    const n = extra.count;
    return extra.game ? `${who} filed ${n} ${game} scores` : `${who} filed ${n} scores`;
  }
  if (kind === 'streak_3') return `${who} played ${game} 3 days in a row`;
  if (kind === 'first_game') return `${who} filed ${game} for the first time`;
  return `${who} filed ${game}`;
};

const presentStory = (kind, row, extra = {}) => ({
  id: `${row.score_id}:${kind}`,
  kind,
  headline: headlineFor(kind, row, extra),
  score_id: Number(row.score_id),
  created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  user: {
    user_id: Number(row.user_id),
    handle: row.handle,
    display_name: row.display_name,
    portrait_url: row.portrait_url,
  },
  game: storyGame(kind, row, extra),
});

const isPerfect = (row) => {
  if (row.slug === 'songless') {
    return Number(row.score) === 5 && Number(row.genres_filed) === 5;
  }
  const rule = CEILING[row.slug];
  if (!rule || !isSolved(row)) return false;
  const value = comparableValue({ ...row, rank_basis: rule.basis });
  return value != null && value === rule.value;
};

const dayRank = (row, peers) => {
  const mine = comparableValue(row);
  if (mine == null) return null;
  const direction = directionOf(row);
  const better = peers.filter((peer) => {
    if (Number(peer.score_id) === Number(row.score_id)) return false;
    if (peer.slug !== row.slug) return false;
    if (isoDay(peer.played_on) !== isoDay(row.played_on)) return false;
    if (row.slug === 'redactle' && Number(peer.hints) > 0) return false;
    const value = comparableValue(peer);
    if (value == null) return false;
    return direction === 'lower' ? value < mine : value > mine;
  });
  const tied = peers.filter((peer) => {
    if (Number(peer.score_id) === Number(row.score_id)) return false;
    if (peer.slug !== row.slug) return false;
    if (isoDay(peer.played_on) !== isoDay(row.played_on)) return false;
    return comparableValue(peer) === mine;
  });
  if (tied.length) return null;
  return better.length + 1;
};

const tookCrown = (row, peers, rank) => {
  if (rank !== 1) return false;
  const filed = new Date(row.created_at).getTime();
  return peers.some((peer) => (
    Number(peer.score_id) !== Number(row.score_id)
    && peer.slug === row.slug
    && isoDay(peer.played_on) === isoDay(row.played_on)
    && new Date(peer.created_at).getTime() < filed
  ));
};

const trophyIds = (rows) => new Set((rows || []).map((row) => row.trophy_id));

const volumeCount = (id) => {
  const match = String(id || '').match(/^(?:game_)?filed_(\d+)$/);
  return match ? Number(match[1]) : null;
};

const detectForScore = ({
  row,
  history,
  scopeScores,
  filedDays,
  trophies,
  viewerToday,
  scope,
  hillGames,
}) => {
  const kinds = [];
  const extras = {};
  row = collapseSongless(row);
  history = collapseRows(history);
  scopeScores = collapseRows(scopeScores);
  const mine = comparableValue(row);
  const direction = directionOf(row);
  const prior = history.filter((item) => Number(item.score_id) !== Number(row.score_id));
  const others = scopeScores.filter((item) => (
    Number(item.score_id) !== Number(row.score_id) && item.slug === row.slug
  ));
  const todayPeers = scopeScores.filter((item) => item.slug === row.slug);
  const authorToday = isoInZone(new Date(row.created_at), safeZone(row.timezone));
  const backfill = isBackfill(row, viewerToday);
  const awards = trophyIds(trophies);
  const recordOk = mine != null && isSolved(row);

  if (recordOk && beats(mine, others, direction)) {
    kinds.push('site_record');
    extras.site_record = { scope };
  }
  if (isPerfect(row)) kinds.push('perfect');
  if (recordOk && prior.length && beats(mine, prior, direction)) {
    kinds.push('personal_best');
  }

  const rank = dayRank(row, todayPeers);
  const snapped = !backfill && hillGames
    ? hillService.snappedStreak(hillGames.get(row.slug), viewerToday)
    : null;
  const snappedHere = Boolean(
    snapped
    && Number(snapped.snapped_by.score_id) === Number(row.score_id)
    && snapped.days >= 5
  );
  if (!backfill && tookCrown(row, todayPeers, rank) && !snappedHere) kinds.push('crown');
  if (snappedHere) {
    const kind = snapped.days >= 10 ? 'hill_snap_10' : 'hill_snap_5';
    kinds.push(kind);
    extras[kind] = { days: snapped.days, held_by: displayName(snapped.king) };
  }

  const streak = streakEnding(filedDays, authorToday);
  if (!backfill && (streak === 14 || streak === 30)) {
    kinds.push('streak_long');
    extras.streak_long = { days: streak };
  }

  if (recordOk && prior.length) {
    const played = isoDay(row.played_on);
    const start = mondayOn(isoInZone(new Date(), safeZone(row.timezone)));
    const end = addIsoDays(start, 6);
    const weekPrior = prior.filter((item) => {
      const day = isoDay(item.played_on);
      return day && day >= start && day <= end;
    });
    if (played >= start && played <= end && weekPrior.length && beats(mine, weekPrior, direction)) {
      kinds.push('week_best');
    }
  }

  if (!backfill && streak === 7) kinds.push('streak_7');
  if (!backfill && awards.has('podium_gold')) kinds.push('podium_gold');
  if (!backfill && awards.has('podium_silver')) kinds.push('podium_silver');
  if (!backfill && awards.has('podium_bronze')) kinds.push('podium_bronze');
  if (!backfill && awards.has('week_streak_7')) kinds.push('seven_straight');
  if (!backfill && awards.has('daily_sweep')) kinds.push('full_desk');
  if (!backfill && awards.has('day_games_gold')) kinds.push('day_games_gold');
  if (!backfill && awards.has('day_games_silver')) kinds.push('day_games_silver');
  if (!backfill && awards.has('day_games_bronze')) kinds.push('day_games_bronze');

  const volume = [...awards].filter((id) => VOLUME.has(id));
  if (!backfill && volume.length) {
    const best = volume.sort((a, b) => volumeCount(b) - volumeCount(a))[0];
    kinds.push('games_played');
    extras.games_played = { count: volumeCount(best), game: best.startsWith('game_') };
  }

  if (!backfill && streak === 3) kinds.push('streak_3');
  if (!backfill && awards.has('game_filed_1')) kinds.push('first_game');

  if (!kinds.length) return null;
  kinds.sort((a, b) => KIND_RANK.get(a) - KIND_RANK.get(b));
  const kind = kinds[0];
  return presentStory(kind, row, extras[kind] || {});
};

const pickEdition = (stories) => {
  const ranked = [...stories].sort((a, b) => {
    const tier = KIND_RANK.get(a.kind) - KIND_RANK.get(b.kind);
    if (tier) return tier;
    return String(b.created_at).localeCompare(String(a.created_at));
  });
  const fill = ranked.filter((story) => story.kind !== 'streak_3' && story.kind !== 'first_game');
  const shorts = ranked.filter((story) => story.kind === 'streak_3');
  const firsts = ranked.filter((story) => story.kind === 'first_game');
  const top = fill[0] || shorts[0] || firsts[0] || null;
  const rest = [];
  for (const story of fill) {
    if (top && story.id === top.id) continue;
    rest.push(story);
  }
  for (const story of shorts) {
    if (top && story.id === top.id) continue;
    if (rest.length >= CAROUSEL_CAP) break;
    rest.push(story);
  }
  if (!rest.length && top?.kind !== 'first_game') {
    for (const story of firsts) rest.push(story);
  } else if (!top) {
    rest.push(...firsts);
  }
  rest.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return {
    top,
    stories: rest.slice(0, CAROUSEL_CAP),
  };
};

const loggedAt = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
};

const presentGameStory = (row) => ({
  id: `game:${row.slug}`,
  kind: 'new_game',
  headline: `${row.name} is on The Daily Score`,
  score_id: null,
  href: `/board?game=${encodeURIComponent(row.slug)}`,
  created_at: loggedAt(row.created_at),
  user: null,
  game: { slug: row.slug, name: row.name },
});

const presentTiktokStory = (row) => ({
  id: `tiktok:${row.video_id}`,
  kind: 'tiktok',
  headline: row.title || 'New TikTok from The Daily Score',
  score_id: null,
  href: row.url,
  created_at: loggedAt(row.posted_at),
  user: null,
  game: null,
});

const listAnnouncements = async () => {
  await tiktokService.refreshIfStale();
  const [games, tiktoks, updates] = await Promise.all([
    query(newsQueries.listGamesAddedToday),
    query(tiktokQueries.listPostedToday),
    productUpdateService.listRecent(),
  ]);
  return [
    ...updates,
    ...games.rows.map(presentGameStory),
    ...tiktoks.rows.map(presentTiktokStory),
  ];
};

const maybeNotifyGlobalTop = async (top) => {
  if (!top?.id || !top.headline) return { notified: 0 };
  if (!TOP_KINDS.includes(top.kind)) return { notified: 0 };
  const claimed = await query(newsTopQueries.claimNotice, [top.id]);
  if (!claimed.rows[0]) return { notified: 0 };
  const authorId = top.user?.user_id ? Number(top.user.user_id) : null;
  const listed = await query(newsTopQueries.listRecipients, [authorId]);
  const ids = listed.rows.map((row) => Number(row.user_id)).filter((id) => Number.isInteger(id) && id > 0);
  if (!ids.length) return { notified: 0 };
  const notificationService = require('./notificationService');
  const pushService = require('./pushService');
  await Promise.all(ids.map((userId) => notificationService.record({
    userId,
    actorId: authorId,
    kind: 'top_story',
    scoreId: top.score_id || null,
    body: top.headline,
  }).catch(() => null)));
  try {
    await pushService.notifyTopStory({
      userIds: ids,
      headline: top.headline,
      scoreId: top.score_id || null,
    });
  } catch (err) {
    console.error('Top story push failed:', err.message);
  }
  return { notified: ids.length };
};

const refreshGlobalTopNotice = async () => {
  try {
    const edition = await list(null, { scope: 'global', tz: 'UTC', skipNotice: true });
    return maybeNotifyGlobalTop(edition.top);
  } catch (err) {
    console.error('Top story notice failed:', err.message);
    return { notified: 0 };
  }
};

const withAnnouncements = (edition, announcements) => {
  const extras = announcements.filter((story) => story.id !== edition.top?.id);
  const pinnedIds = new Set(extras.map((story) => story.id));
  const rest = (edition.stories || []).filter((story) => !pinnedIds.has(story.id));
  const room = Math.max(0, CAROUSEL_CAP - extras.length);
  return {
    ...edition,
    stories: extras.length > CAROUSEL_CAP ? extras : [...extras, ...rest.slice(0, room)],
  };
};

const readScope = async (userId, requested) => {
  if (requested === 'friends') {
    if (!userId) httpError(401, 'Not authenticated');
    return 'friends';
  }
  if (requested === 'global' || requested === 'everyone') return 'everyone';
  if (!userId) return 'everyone';
  const found = await query(newsQueries.findScope, [userId]);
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

  const viewerToday = isoInZone(new Date(), timezone);
  const announcements = await listAnnouncements();
  const todayRows = await query(newsQueries.listFiledToday, [timezone, viewerId, userIds]);
  const filed = todayRows.rows;
  const finish = async (edition) => {
    const stamped = await newsStoryService.attachEngagement(edition, viewerId);
    if (scope === 'everyone' && queryParams.skipNotice !== true) {
      maybeNotifyGlobalTop(stamped.top).catch((err) => {
        console.error('Top story notice failed:', err.message);
      });
    }
    return stamped;
  };
  if (!filed.length) {
    return finish(withAnnouncements({ scope, today: viewerToday, top: null, stories: [] }, announcements));
  }

  const gameIds = [...new Set(filed.map((row) => Number(row.game_id)))];
  const authorIds = [...new Set(filed.map((row) => Number(row.user_id)))];
  const scoreIds = filed.map((row) => Number(row.score_id));

  const [scopeScores, history, filedDays, trophies] = await Promise.all([
    query(newsQueries.listScopeScores, [gameIds, viewerId, userIds]),
    query(newsQueries.listAuthorGameScores, [authorIds, gameIds]),
    query(newsQueries.listGameFiledDays, [authorIds, gameIds]),
    query(trophyQueries.listForScores, [scoreIds]),
  ]);

  const historyByAuthorGame = new Map();
  for (const row of history.rows) {
    const key = `${row.user_id}:${row.game_id}`;
    const listRows = historyByAuthorGame.get(key) || [];
    listRows.push(row);
    historyByAuthorGame.set(key, listRows);
  }

  const daysByAuthorGame = new Map();
  for (const row of filedDays.rows) {
    const key = `${row.user_id}:${row.game_id}`;
    const set = daysByAuthorGame.get(key) || new Set();
    if (row.filed_on) set.add(String(row.filed_on).slice(0, 10));
    daysByAuthorGame.set(key, set);
  }

  const trophiesByScore = new Map();
  for (const row of trophies.rows) {
    const id = Number(row.source_score_id);
    const listRows = trophiesByScore.get(id) || [];
    listRows.push(row);
    trophiesByScore.set(id, listRows);
  }

  const hillGames = hillService.kingsByGameDay(scopeScores.rows);
  const stories = [];
  for (const row of filed) {
    const key = `${row.user_id}:${row.game_id}`;
    const story = detectForScore({
      row,
      history: historyByAuthorGame.get(key) || [],
      scopeScores: scopeScores.rows,
      filedDays: daysByAuthorGame.get(key) || new Set(),
      trophies: trophiesByScore.get(Number(row.score_id)) || [],
      viewerToday,
      scope,
      hillGames,
    });
    if (story) stories.push(story);
  }

  return finish(withAnnouncements({ scope, today: viewerToday, ...pickEdition(stories) }, announcements));
};

module.exports = {
  list,
  detectForScore,
  pickEdition,
  withAnnouncements,
  headlineFor,
  maybeNotifyGlobalTop,
  refreshGlobalTopNotice,
  TOP_KINDS,
  REGULAR_KINDS,
};
