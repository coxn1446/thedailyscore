const { isDbHealthy, query } = require('../db');
const trophyQueries = require('../queries/trophyQueries');
const { present, REPEATABLE, metalTrophyId } = require('./trophyCatalog');

const FEATURED_LIMIT = 3;

const featureTrophies = (earned) => {
  const list = Array.isArray(earned) ? earned : [];
  const lead = list.filter((row) => row.trophy_id === 'polyglot_5');
  const rest = list.filter((row) => row.trophy_id !== 'polyglot_5');
  return [...lead, ...rest].slice(0, FEATURED_LIMIT);
};
const SWEEP_MIN_ENABLED = 3;
const STREAK_DAYS = 7;
const POLYGLOT_GAMES = 5;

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

const hasStreak = (days, endDay, length) => {
  const set = new Set((days || []).map(isoDay).filter(Boolean));
  if (!endDay || !set.has(endDay)) return false;
  for (let offset = 0; offset < length; offset += 1) {
    if (!set.has(addIsoDays(endDay, -offset))) return false;
  }
  return true;
};

const syncPodiumForDay = async (gameId, playedOn, {
  forUserId = null,
  awardedAt = null,
  peers = null,
  category = '',
} = {}) => {
  const day = isoDay(playedOn);
  if (!gameId || !day) return [];
  const genre = category == null ? '' : String(category);
  // One podium row per reader/game/day. Songless genres share a game_id, so only the
  // default Top Hits board (and non-Songless empty category) writes podium seals.
  if (genre && genre !== 'top-hits') return [];
  const peerRows = peers || (await query(trophyQueries.listDayPeers, [gameId, day, genre])).rows;
  const ranks = dayRankMap(peerRows);
  await query(trophyQueries.deletePodiumForDay, [gameId, day, genre]);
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

const evaluateAfterScore = async ({
  userId,
  scoreId,
  playedOn,
  game,
  category = '',
  saved,
  historySansCurrent = [],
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
  await tryAward('first_filing', Number(scoreCount.rows[0]?.count) === 1);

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
    const podium = await syncPodiumForDay(gameId, day, { forUserId: userId, category: genre });
    awarded.push(...podium);
  }

  if (day) {
    const days = await query(trophyQueries.listPlayedDays, [userId]);
    await tryAward('week_streak_7', hasStreak(days.rows.map((row) => row.played_on), day, STREAK_DAYS));
  }

  if (day) {
    const counted = await query(trophyQueries.countScoresOnDay, [userId, day]);
    if (Number(counted.rows[0]?.count) === POLYGLOT_GAMES) {
      const { rows } = await query(trophyQueries.insertPolyglotDay, [userId, scoreId, null, day]);
      const row = rows[0];
      if (row) awarded.push(await enrichGame(row));
    }
  }

  return awarded;
};

const backfillHistorical = async ({ clear = true } = {}) => {
  requireDb();
  if (clear) await query(trophyQueries.clearAll);

  const listed = await query(trophyQueries.listBackfillScores);
  const rows = listed.rows;
  const peersByDay = new Map();
  for (const row of rows) {
    const key = `${row.game_id}:${isoDay(row.played_on)}:${row.category || ''}`;
    const list = peersByDay.get(key) || [];
    list.push(row);
    peersByDay.set(key, list);
  }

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
    const days = new Set();
    const postsByDay = new Map();
    const slugsByDay = new Map();

    for (const row of scores) {
      const scoreId = Number(row.score_id);
      const gameId = Number(row.game_id);
      const day = isoDay(row.played_on);
      const genre = row.category || '';
      const priorKey = `${gameId}:${genre}`;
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

      const seenBefore = [...priorByGame.values()].reduce((sum, list) => sum + list.length, 0);
      await tryAward('first_filing', seenBefore === 0);

      const prior = priorByGame.get(priorKey) || [];
      const place = personalPlace(row, prior, game);
      await tryAward(metalTrophyId('new_high', place), place != null, gameId);
      priorByGame.set(priorKey, [...prior, row]);

      if (day) {
        const filed = slugsByDay.get(day) || new Set();
        filed.add(row.slug);
        slugsByDay.set(day, filed);
        if (enabled.length >= SWEEP_MIN_ENABLED) {
          await tryAward('daily_sweep', enabled.every((slug) => filed.has(slug)));
        }
      }

      if (day) {
        days.add(day);
        await tryAward('week_streak_7', hasStreak([...days], day, STREAK_DAYS));
      }

      if (day) {
        const filedToday = (postsByDay.get(day) || 0) + 1;
        postsByDay.set(day, filedToday);
        if (filedToday === POLYGLOT_GAMES) {
          const { rows } = await query(trophyQueries.insertPolyglotDay, [
            userId,
            scoreId,
            awardedAt,
            day,
          ]);
          if (rows[0]) awards += 1;
        }
      }
    }
  }

  for (const [key, peers] of peersByDay) {
    const [gameId, day, genre = ''] = key.split(':');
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
    });
    awards += placed.length;
  }

  return { users, scores: rows.length, awards, cleared: Boolean(clear) };
};

module.exports = {
  listForUser,
  listForScore,
  earnedForScores,
  evaluateAfterScore,
  backfillHistorical,
  syncPodiumForDay,
  FEATURED_LIMIT,
  featureTrophies,
};
