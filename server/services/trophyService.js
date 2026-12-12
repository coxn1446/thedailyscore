const { isDbHealthy, query } = require('../db');
const trophyQueries = require('../queries/trophyQueries');
const { songless } = require('../parsers');
const { present, REPEATABLE, metalTrophyId, FILED_THRESHOLDS } = require('./trophyCatalog');

const FEATURED_LIMIT = 3;
const DAY_TIERS = [
  [3, 'day_games_bronze'],
  [5, 'day_games_silver'],
  [10, 'day_games_gold'],
];

const featureRank = (row) => {
  const id = row?.trophy_id || '';
  if (id === 'day_games_gold') return 0;
  if (id === 'day_games_silver') return 1;
  if (id === 'day_games_bronze') return 2;
  if (id.startsWith('filed_')) return 3;
  if (id.startsWith('podium_')) return 4;
  if (id.startsWith('game_filed_')) return 5;
  return 6;
};

const featureTrophies = (earned) => {
  const list = Array.isArray(earned) ? earned : [];
  return [...list].sort((a, b) => featureRank(a) - featureRank(b)).slice(0, FEATURED_LIMIT);
};
const SWEEP_MIN_ENABLED = 5;
const HINT_SLUGS = new Set(['redactle', 'semantle']);

const requireDb = () => {
  if (!isDbHealthy()) {
    const err = new Error('Database is unavailable. Start Postgres and apply server/db/schema.sql.');
    err.status = 503;
    throw err;
  }
};

const flagged = (value) => value === true || value === 't';

const isoDay = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

const localDay = (timeZone, when) => {
  const date = when instanceof Date ? when : new Date(when);
  if (Number.isNaN(date.getTime())) return '';
  const zone = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;
    if (!year || !month || !day) return '';
    return `${year}-${month}-${day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const parseGenres = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const genreSlices = (row) => {
  if (row.slug !== 'songless') return [row];
  const genres = parseGenres(row.genres);
  if (!genres.length) return [row];
  return genres.map((genre) => ({
    ...row,
    category: genre.category,
    score: genre.score == null ? row.score : Number(genre.score),
    solved: genre.solved !== false && genre.solved !== 'f',
    snippet: genre.snippet || row.snippet,
  }));
};

const tallyPeer = (row) => {
  if (row.slug !== 'songless') return row;
  const tally = songless.tallyRow(row);
  return {
    ...row,
    category: songless.podiumCategory,
    score: tally.points,
    genres_filed: tally.filed,
  };
};

const rememberPeers = (peersByDay, row) => {
  if (row.slug === 'songless') {
    const slice = tallyPeer(row);
    const key = `${slice.game_id}:${isoDay(slice.played_on)}:${songless.podiumCategory}:`;
    const list = peersByDay.get(key) || [];
    list.push(slice);
    peersByDay.set(key, list);
    return;
  }
  const hint = hintSliceOf(row.slug, row.hints) || '';
  const key = `${row.game_id}:${isoDay(row.played_on)}:${row.category || ''}:${hint}`;
  const list = peersByDay.get(key) || [];
  list.push(row);
  peersByDay.set(key, list);
};

const hintSliceOf = (slug, hints) => {
  if (!HINT_SLUGS.has(slug)) return null;
  const count = hints == null || Number.isNaN(Number(hints)) ? 0 : Number(hints);
  return count > 0 ? 'used' : 'none';
};

const addIsoDays = (iso, days) => {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
};

const enrichGame = async (row) => {
  if (!row) return null;
  if (row.game_slug || row.game_name || row.game_id == null) return present(row);
  const meta = await query(trophyQueries.findGameMeta, [row.game_id]);
  return present({
    ...row,
    game_slug: meta.rows[0]?.slug || null,
    game_name: meta.rows[0]?.name || null,
  });
};

const listForUser = async (userId) => {
  requireDb();
  const { rows } = await query(trophyQueries.listForUser, [userId]);
  return rows.map(present).filter(Boolean);
};

const listForScore = async (scoreId) => {
  requireDb();
  const { rows } = await query(trophyQueries.listForScore, [scoreId]);
  return rows.map(present).filter(Boolean);
};

const earnedForScores = async (scoreIds) => {
  const ids = [...new Set((scoreIds || []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
  if (!ids.length) return new Map();
  requireDb();
  const { rows } = await query(trophyQueries.listForScores, [ids]);
  const byScore = new Map();
  for (const row of rows) {
    const scoreId = Number(row.source_score_id);
    const list = byScore.get(scoreId) || [];
    list.push(present({ ...row, source_score_id: scoreId }));
    byScore.set(scoreId, list);
  }
  return byScore;
};

const award = async (userId, trophyId, scoreId, awardedAt = null, gameId = null) => {
  const gameKey = gameId == null ? null : Number(gameId);
  if (awardedAt) {
    const sql = REPEATABLE.has(trophyId) ? trophyQueries.upsertHistorical : trophyQueries.insertHistorical;
    const { rows } = await query(sql, [userId, trophyId, scoreId, awardedAt, gameKey]);
    return enrichGame(rows[0] || null);
  }
  const sql = REPEATABLE.has(trophyId) ? trophyQueries.upsertRepeatable : trophyQueries.insertOneShot;
  const { rows } = await query(sql, [userId, trophyId, scoreId, gameKey]);
  return enrichGame(rows[0] || null);
};

const comparableValue = (row, basis) => {
  if (basis === 'guesses') {
    if (row.solved === false || row.solved === 'f') return null;
    if (row.guesses == null || Number.isNaN(Number(row.guesses))) return null;
    return Number(row.guesses);
  }
  if (row.score == null || Number.isNaN(Number(row.score))) return null;
  return Number(row.score);
};

const personalPlace = (row, prior, game) => {
  const basis = game.rank_basis === 'guesses' ? 'guesses' : 'score';
  const direction = game.sort_direction === 'lower' || basis === 'guesses' ? 'lower' : 'higher';
  const mine = comparableValue(row, basis);
  if (mine == null) return null;
  const pool = [...prior, row];
  const sorted = [...pool].sort((a, b) => {
    const av = comparableValue(a, basis);
    const bv = comparableValue(b, basis);
    if (av == null && bv == null) return Number(a.score_id || 0) - Number(b.score_id || 0);
    if (av == null) return 1;
    if (bv == null) return -1;
    if (av !== bv) return direction === 'lower' ? av - bv : bv - av;
    return Number(a.score_id || 0) - Number(b.score_id || 0);
  });
  const index = sorted.findIndex((entry) => Number(entry.score_id) === Number(row.score_id));
  if (index < 0 || index > 2) return null;
  return index + 1;
};

const guessSortValue = (row, guessCap) => {
  if (row.solved === false || row.solved === 'f') {
    return guessCap == null ? 2147483647 : Number(guessCap) + 1;
  }
  if (row.guesses == null || Number.isNaN(Number(row.guesses))) return 2147483647;
  return Number(row.guesses);
};

const dayRankMap = (peers) => {
  if (!peers.length) return new Map();
  const sample = peers[0];
  const basis = sample.rank_basis === 'guesses' ? 'guesses' : 'score';
  const lower = sample.sort_direction === 'lower' || basis === 'guesses';
  const guessCap = sample.guess_cap == null ? null : Number(sample.guess_cap);
  const sorted = [...peers].sort((a, b) => {
    if (basis === 'guesses') {
      const aMiss = a.solved === false || a.solved === 'f' ? 1 : 0;
      const bMiss = b.solved === false || b.solved === 'f' ? 1 : 0;
      if (aMiss !== bMiss) return aMiss - bMiss;
      const av = guessSortValue(a, guessCap);
      const bv = guessSortValue(b, guessCap);
      if (av !== bv) return av - bv;
    } else {
      const av = a.score == null ? null : Number(a.score);
      const bv = b.score == null ? null : Number(b.score);
      if (av == null && bv == null) return Number(a.score_id) - Number(b.score_id);
      if (av == null) return 1;
      if (bv == null) return -1;
      if (av !== bv) return lower ? av - bv : bv - av;
      const aFiled = a.genres_filed == null ? null : Number(a.genres_filed);
      const bFiled = b.genres_filed == null ? null : Number(b.genres_filed);
      if (aFiled != null && bFiled != null && aFiled !== bFiled) return bFiled - aFiled;
    }
    return Number(a.score_id) - Number(b.score_id);
  });
  const ranks = new Map();
  sorted.forEach((row, index) => ranks.set(Number(row.score_id), index + 1));
  return ranks;
};

const enabledSlugs = async (userId) => {
  const { rows } = await query(trophyQueries.listEnabledSlugs, [userId]);
  return rows.filter((row) => flagged(row.enabled)).map((row) => row.slug);
};

const mondayOf = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const delta = weekday === 0 ? 6 : weekday - 1;
  date.setUTCDate(date.getUTCDate() - delta);
  return date.toISOString().slice(0, 10);
};

const weekMonday = (filingDay, filedDays) => {
  if (!filingDay) return '';
  const monday = mondayOf(filingDay);
  for (let offset = 0; offset < 7; offset += 1) {
    if (!filedDays.has(addIsoDays(monday, offset))) return '';
  }
  return monday;
};

const syncPodiumForDay = async (gameId, playedOn, {
  forUserId = null,
  awardedAt = null,
  peers = null,
  category = '',
  hintSlice = null,
  slug = '',
} = {}) => {
  const day = isoDay(playedOn);
  if (!gameId || !day) return [];
  let genre = category == null ? '' : String(category);
  const slice = hintSlice == null || hintSlice === '' ? null : String(hintSlice);
  const gameSlug = slug || peers?.[0]?.slug || '';
  // One podium row per reader/game/day. Songless genres share that total.
  // Redactle writes the no-hints board only; a hinted solve does not place.
  if (gameSlug === 'songless' || genre === songless.podiumCategory || songless.ids.has(genre)) {
    genre = songless.podiumCategory;
  } else if (genre && genre !== 'top-hits') return [];
  if (gameSlug === 'redactle' && slice === 'used') {
    await query(trophyQueries.deletePodiumForDay, [gameId, day, genre, 'used']);
    return [];
  }
  const loaded = peers || (await query(trophyQueries.listDayPeers, [gameId, day, genre, slice])).rows;
  const peerRows = (gameSlug === 'songless' || loaded[0]?.slug === 'songless')
    ? loaded.map(tallyPeer)
    : loaded;
  const ranks = dayRankMap(peerRows);
  await query(trophyQueries.deletePodiumForDay, [gameId, day, genre, slice]);
  if ((gameSlug || peerRows[0]?.slug) === 'redactle') {
    await query(trophyQueries.deletePodiumForDay, [gameId, day, genre, 'used']);
  }
  const awarded = [];
  for (const peer of peerRows) {
    const rank = ranks.get(Number(peer.score_id));
    if (!Number.isInteger(rank) || rank < 1 || rank > 3) continue;
    const trophyId = metalTrophyId('podium', rank);
    const { rows } = await query(trophyQueries.insertPodiumDay, [
      peer.user_id,
      trophyId,
      peer.score_id,
      awardedAt,
      gameId,
      day,
    ]);
    const row = rows[0];
    if (!row) continue;
    if (forUserId != null && Number(peer.user_id) !== Number(forUserId)) continue;
    awarded.push(await enrichGame(row));
  }
  return awarded.filter(Boolean);
};

const awardVolume = async (tryAward, total, gameTotal, gameId) => {
  for (const count of FILED_THRESHOLDS) {
    if (total === count) await tryAward(`filed_${count}`, true);
    if (gameId && gameTotal === count) await tryAward(`game_filed_${count}`, true, gameId);
  }
};

const awardDayGames = async (userId, scoreId, filingDay, count, awardedAt = null) => {
  const awarded = [];
  if (!filingDay) return awarded;
  for (const [need, trophyId] of DAY_TIERS) {
    if (count < need) continue;
    const { rows } = await query(trophyQueries.insertDayGame, [
      userId,
      trophyId,
      scoreId,
      awardedAt,
      filingDay,
    ]);
    if (rows[0]) awarded.push(await enrichGame(rows[0]));
  }
  return awarded;
};

const awardWeekStreak = async (userId, scoreId, filingDay, filedDays, awardedAt = null) => {
  const monday = weekMonday(filingDay, filedDays);
  if (!monday) return null;
  const { rows } = await query(trophyQueries.insertWeekStreak, [
    userId,
    scoreId,
    awardedAt,
    monday,
  ]);
  return rows[0] ? enrichGame(rows[0]) : null;
};

const evaluateAfterScore = async ({
  userId,
  scoreId,
  playedOn,
  game,
  category = '',
  saved,
  historySansCurrent = [],
  timezone = 'UTC',
  hints = null,
  now = new Date(),
}) => {
  requireDb();
  const awarded = [];
  const day = isoDay(playedOn);
  const gameId = game?.game_id == null ? null : Number(game.game_id);
  const genre = category == null ? '' : String(category);

  const tryAward = async (trophyId, eligible, scopeGameId = null) => {
    if (!eligible || !trophyId) return;
    const row = await award(userId, trophyId, scoreId, null, scopeGameId);
    if (row) awarded.push(row);
  };

  const scoreCount = await query(trophyQueries.countScores, [userId]);
  const total = Number(scoreCount.rows[0]?.count) || 0;
  await tryAward('first_filing', total === 1);

  let gameTotal = 0;
  if (gameId) {
    const gameCounted = await query(trophyQueries.countScoresForGame, [userId, gameId]);
    gameTotal = Number(gameCounted.rows[0]?.count) || 0;
  }
  await awardVolume(tryAward, total, gameTotal, gameId);

  if (game && saved) {
    const place = personalPlace(
      { ...saved, score_id: scoreId },
      historySansCurrent,
      game
    );
    await tryAward(metalTrophyId('new_high', place), place != null, gameId);
  }

  if (day) {
    const enabled = await enabledSlugs(userId);
    if (enabled.length >= SWEEP_MIN_ENABLED) {
      const filed = await query(trophyQueries.listSlugsOnDay, [userId, day]);
      const have = new Set(filed.rows.map((row) => row.slug));
      await tryAward('daily_sweep', enabled.every((slug) => have.has(slug)));
    }
  }

  if (gameId && day) {
    const podium = await syncPodiumForDay(gameId, day, {
      forUserId: userId,
      category: genre,
      hintSlice: hintSliceOf(game?.slug, hints),
      slug: game?.slug || '',
    });
    awarded.push(...podium);
  }

  const filingDay = localDay(timezone, now);
  if (filingDay) {
    const counted = await query(trophyQueries.countScoresOnLocalDay, [userId, filingDay]);
    const filedToday = Number(counted.rows[0]?.count) || 0;
    awarded.push(...await awardDayGames(userId, scoreId, filingDay, filedToday));
    const filed = await query(trophyQueries.listFiledDays, [userId]);
    const filedDays = new Set(filed.rows.map((row) => isoDay(row.filed_on)).filter(Boolean));
    filedDays.add(filingDay);
    const week = await awardWeekStreak(userId, scoreId, filingDay, filedDays);
    if (week) awarded.push(week);
  }

  return awarded;
};

const backfillHistorical = async ({ clear = true } = {}) => {
  requireDb();
  if (clear) await query(trophyQueries.clearAll);

  const listed = await query(trophyQueries.listBackfillScores);
  const rows = listed.rows;
  const peersByDay = new Map();
  for (const row of rows) rememberPeers(peersByDay, row);

  const byUser = new Map();
  for (const row of rows) {
    const userId = Number(row.user_id);
    const list = byUser.get(userId) || [];
    list.push(row);
    byUser.set(userId, list);
  }

  let users = 0;
  let awards = 0;
  for (const [userId, scores] of byUser) {
    users += 1;
    const enabled = await enabledSlugs(userId);
    const priorByGame = new Map();
    const gameCounts = new Map();
    const postsByDay = new Map();
    const slugsByDay = new Map();
    const filedDays = new Set();
    let seen = 0;

    for (const row of scores) {
      const scoreId = Number(row.score_id);
      const gameId = Number(row.game_id);
      const day = isoDay(row.played_on);
      const awardedAt = row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString();
      const game = {
        game_id: gameId,
        slug: row.slug,
        name: row.game_name,
        rank_basis: row.rank_basis,
        sort_direction: row.sort_direction,
        guess_cap: row.guess_cap,
      };
      const tryAward = async (trophyId, eligible, scopeGameId = null) => {
        if (!eligible || !trophyId) return;
        const saved = await award(userId, trophyId, scoreId, awardedAt, scopeGameId);
        if (saved) awards += 1;
      };

      seen += 1;
      const gameTotal = (gameCounts.get(gameId) || 0) + 1;
      gameCounts.set(gameId, gameTotal);
      await tryAward('first_filing', seen === 1);
      await awardVolume(tryAward, seen, gameTotal, gameId);
      for (const slice of genreSlices(row)) {
        const priorKey = `${gameId}:${slice.category || ''}`;
        const prior = priorByGame.get(priorKey) || [];
        const place = personalPlace(slice, prior, game);
        await tryAward(metalTrophyId('new_high', place), place != null, gameId);
        priorByGame.set(priorKey, [...prior, slice]);
      }

      if (day) {
        const filed = slugsByDay.get(day) || new Set();
        filed.add(row.slug);
        slugsByDay.set(day, filed);
        if (enabled.length >= SWEEP_MIN_ENABLED) {
          await tryAward('daily_sweep', enabled.every((slug) => filed.has(slug)));
        }
      }

      const filedDay = localDay(row.timezone, row.created_at);
      if (filedDay) {
        filedDays.add(filedDay);
        const week = await awardWeekStreak(userId, scoreId, filedDay, filedDays, awardedAt);
        if (week) awards += 1;
        const filedToday = (postsByDay.get(filedDay) || 0) + 1;
        postsByDay.set(filedDay, filedToday);
        const gained = await awardDayGames(userId, scoreId, filedDay, filedToday, awardedAt);
        awards += gained.length;
      }
    }
  }

  for (const [key, peers] of peersByDay) {
    const [gameId, day, genre = '', slice = ''] = key.split(':');
    const latest = peers[peers.length - 1];
    const awardedAt = latest?.created_at instanceof Date
      ? latest.created_at.toISOString()
      : latest?.created_at
        ? new Date(latest.created_at).toISOString()
        : null;
    const placed = await syncPodiumForDay(Number(gameId), day, {
      awardedAt,
      peers,
      category: genre,
      hintSlice: slice || null,
    });
    awards += placed.length;
  }

  return { users, scores: rows.length, awards, cleared: Boolean(clear) };
};

const stampOf = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
};

const repairAwards = async () => {
  requireDb();
  await query(trophyQueries.deleteDayGames);
  await query(trophyQueries.deleteVolume);
  await query(trophyQueries.deleteSweep);
  const listed = await query(trophyQueries.listBackfillScores);
  const rows = listed.rows;
  const byUser = new Map();
  const peersByDay = new Map();
  for (const row of rows) {
    const userId = Number(row.user_id);
    const list = byUser.get(userId) || [];
    list.push(row);
    byUser.set(userId, list);
    rememberPeers(peersByDay, row);
  }

  let dayAwards = 0;
  for (const [userId, scores] of byUser) {
    const postsByDay = new Map();
    for (const row of scores) {
      const filedDay = localDay(row.timezone, row.created_at);
      if (!filedDay) continue;
      const filedToday = (postsByDay.get(filedDay) || 0) + 1;
      postsByDay.set(filedDay, filedToday);
      const gained = await awardDayGames(
        userId,
        Number(row.score_id),
        filedDay,
        filedToday,
        stampOf(row.created_at)
      );
      dayAwards += gained.length;
    }
  }

  let volume = 0;
  for (const [userId, scores] of byUser) {
    const byGame = new Map();
    let total = 0;
    for (const row of scores) {
      total += 1;
      const gameId = Number(row.game_id);
      const gameTotal = (byGame.get(gameId) || 0) + 1;
      byGame.set(gameId, gameTotal);
      const tryAward = async (trophyId, eligible, scopeGameId = null) => {
        if (!eligible || !trophyId) return;
        const saved = await award(
          userId,
          trophyId,
          Number(row.score_id),
          stampOf(row.created_at),
          scopeGameId
        );
        if (saved) volume += 1;
      };
      await awardVolume(tryAward, total, gameTotal, gameId);
    }
  }

  let podium = 0;
  for (const [key, peers] of peersByDay) {
    const [gameId, day, genre = '', slice = ''] = key.split(':');
    const placed = await syncPodiumForDay(Number(gameId), day, {
      peers,
      category: genre,
      hintSlice: slice || null,
      awardedAt: stampOf(peers[peers.length - 1]?.created_at),
    });
    podium += placed.length;
  }

  let sweep = 0;
  for (const [userId, scores] of byUser) {
    const enabled = await enabledSlugs(userId);
    if (enabled.length < SWEEP_MIN_ENABLED) continue;
    const slugsByDay = new Map();
    for (const row of scores) {
      const day = isoDay(row.played_on);
      if (!day) continue;
      const filed = slugsByDay.get(day) || new Set();
      if (filed.has(row.slug)) continue;
      filed.add(row.slug);
      slugsByDay.set(day, filed);
      if (!enabled.every((slug) => filed.has(slug))) continue;
      const saved = await award(
        userId,
        'daily_sweep',
        Number(row.score_id),
        stampOf(row.created_at),
        null
      );
      if (saved) sweep += 1;
      break;
    }
  }

  return { scores: rows.length, dayAwards, volume, podium, sweep };
};

const backfillWeekStreak = async () => {
  requireDb();
  await query(trophyQueries.deleteWeekStreak);
  const listed = await query(trophyQueries.listBackfillScores);
  const byUser = new Map();
  for (const row of listed.rows) {
    const userId = Number(row.user_id);
    const list = byUser.get(userId) || [];
    list.push(row);
    byUser.set(userId, list);
  }

  let awards = 0;
  for (const [userId, userScores] of byUser) {
    const filedDays = new Set();
    for (const row of userScores) {
      const filedDay = localDay(row.timezone, row.created_at);
      if (!filedDay) continue;
      filedDays.add(filedDay);
      const awardedAt = row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString();
      const saved = await awardWeekStreak(
        userId,
        Number(row.score_id),
        filedDay,
        filedDays,
        awardedAt
      );
      if (saved) awards += 1;
    }
  }
  return { scores: listed.rows.length, awards };
};

module.exports = {
  listForUser,
  listForScore,
  earnedForScores,
  evaluateAfterScore,
  backfillHistorical,
  backfillWeekStreak,
  repairAwards,
  syncPodiumForDay,
  FEATURED_LIMIT,
  featureTrophies,
};
