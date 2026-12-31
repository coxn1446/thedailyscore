import { clientTimezone } from './identity';
import { guestEnabledSlugs, readGuest } from './guestCache';
import { songlessTally } from './songlessScore';

const GUEST_USER_ID = 0;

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

const projectSongless = (rows, category = 'all') => rows.flatMap((row) => {
  if (row?.game?.slug !== 'songless') return [row];
  const genres = Array.isArray(row.genres) ? row.genres : [];
  if (!category || category === 'all') {
    const source = genres.length
      ? genres
      : (row.category && row.category !== 'all' ? [{ category: row.category, score: row.score }] : []);
    const tally = songlessTally(source);
    return [{
      ...row,
      score: tally.points,
      genres_filed: tally.filed,
      songless_total: true,
      category: 'all',
      snippet: '',
    }];
  }
  if (!genres.length) return [];
  const genre = genres.find((item) => item.category === category);
  if (!genre) return [];
  return [{
    ...row,
    score: genre.score,
    snippet: genre.snippet || row.snippet,
    category: genre.category,
    solved: genre.solved !== false,
    songless_total: false,
    genres_filed: null,
  }];
});

const enabledScores = () => {
  const enabled = guestEnabledSlugs();
  return readGuest().scores.filter((row) => {
    const slug = row?.game?.slug;
    if (!slug) return false;
    return !enabled || enabled.has(slug);
  });
};

const LOWER_SCORE = new Set(['fermi', 'travle', 'cinenerdle', 'songless']);

const directionOf = (game, row) => {
  const basis = game?.rank_basis || row?.game?.rank_basis;
  if (basis === 'guesses') return 'lower';
  if (game?.sort_direction === 'lower' || row?.game?.sort_direction === 'lower') return 'lower';
  const slug = game?.slug || row?.game?.slug || row?.slug;
  if (LOWER_SCORE.has(slug)) return 'lower';
  return 'higher';
};

const basisOf = (game, row) => (
  game?.rank_basis || row?.game?.rank_basis || 'score'
);

const dailyValue = (entry, basis) => {
  if (basis === 'guesses') {
    if (entry.solved === false) return Number.POSITIVE_INFINITY;
    if (entry.guesses == null || Number.isNaN(Number(entry.guesses))) return null;
    return Number(entry.guesses);
  }
  if (entry.solved === false) return Number.POSITIVE_INFINITY;
  if (entry.score == null || Number.isNaN(Number(entry.score))) return null;
  return Number(entry.score);
};

const summaryValue = (entry, basis, kind) => {
  if (kind === 'week-total') {
    if (entry.total != null && !Number.isNaN(Number(entry.total))) return Number(entry.total);
    if (entry.score != null && !Number.isNaN(Number(entry.score))) return Number(entry.score);
    return null;
  }
  if (basis === 'guesses') {
    if (entry.average != null && !Number.isNaN(Number(entry.average))) return Number(entry.average);
    if (entry.best != null && !Number.isNaN(Number(entry.best))) return Number(entry.best);
    return null;
  }
  if (entry.weighted != null && !Number.isNaN(Number(entry.weighted))) return Number(entry.weighted);
  if (entry.average != null && !Number.isNaN(Number(entry.average))) return Number(entry.average);
  if (entry.score != null && !Number.isNaN(Number(entry.score))) return Number(entry.score);
  return null;
};

const compareValues = (a, b, direction) => {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (a === b) return 0;
  if (direction === 'lower') return a < b ? -1 : 1;
  return a > b ? -1 : 1;
};

const rerank = (entries, valueOf, direction) => {
  const sorted = [...entries].sort((left, right) => {
    const byValue = compareValues(valueOf(left), valueOf(right), direction);
    if (byValue !== 0) return byValue;
    const leftFiled = left.genres_filed == null ? null : Number(left.genres_filed);
    const rightFiled = right.genres_filed == null ? null : Number(right.genres_filed);
    if (leftFiled != null && rightFiled != null) {
      if (leftFiled !== rightFiled) return rightFiled - leftFiled;
      return (Number(left.score_id) || 0) - (Number(right.score_id) || 0);
    }
    const leftId = Number(left.user_id) || 0;
    const rightId = Number(right.user_id) || 0;
    return leftId - rightId;
  });
  const strict = sorted.some((entry) => entry.genres_filed != null);
  let rank = 0;
  let previous = null;
  return sorted.map((entry, index) => {
    const value = valueOf(entry);
    if (strict || index === 0 || compareValues(value, previous, direction) !== 0) {
      rank = index + 1;
      previous = value;
    }
    return { ...entry, rank };
  });
};

const baseGuest = (overrides = {}) => ({
  user_id: GUEST_USER_ID,
  handle: null,
  display_name: 'Guest',
  portrait_url: null,
  mine: true,
  local: true,
  ...overrides,
});

const dailyEntryFrom = (row, game) => {
  const basis = basisOf(game, row);
  return baseGuest({
    score_id: row.local_id,
    rank: null,
    score: basis === 'guesses' ? null : row.score,
    guesses: basis === 'guesses' ? row.guesses : null,
    solved: row.solved !== false,
    best: null,
    average: null,
    total: null,
    layout: 'score',
    snippet: row.snippet || '',
    puzzle_number: row.puzzle_number ?? null,
    played_on: row.played_on || null,
    songless_total: row.songless_total === true,
    genres_filed: row.genres_filed == null ? null : Number(row.genres_filed),
  });
};

const mean = (values) => {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const summaryFrom = (rows, game, kind) => {
  if (!rows.length) return null;
  const sample = rows[0];
  const basis = basisOf(game, sample);
  const direction = directionOf(game, sample);
  if (basis === 'guesses') {
    const solved = rows.filter((row) => row.solved !== false && row.guesses != null);
    const guesses = solved.map((row) => Number(row.guesses)).filter((value) => Number.isFinite(value));
    const average = mean(guesses);
    const best = guesses.length ? Math.min(...guesses) : null;
    return baseGuest({
      score_id: null,
      layout: 'summary',
      score: null,
      guesses: null,
      solved: best != null,
      best,
      average,
      total: null,
      played: rows.length,
      solves: solved.length,
      snippet: '',
      puzzle_number: null,
      played_on: null,
      weighted: average,
      multiplier: 100,
    });
  }
  const scores = rows
    .map((row) => Number(row.score))
    .filter((value) => Number.isFinite(value));
  if (!scores.length) return null;
  const average = mean(scores);
  const total = scores.reduce((sum, value) => sum + value, 0);
  const best = direction === 'lower' ? Math.min(...scores) : Math.max(...scores);
  return baseGuest({
    score_id: null,
    layout: 'summary',
    score: kind === 'week-total' ? total : average,
    guesses: null,
    solved: true,
    best,
    average,
    total,
    played: rows.length,
    solves: rows.length,
    snippet: '',
    puzzle_number: null,
    played_on: null,
    weighted: average,
    multiplier: 100,
  });
};

const scoresForSlug = (slug) => enabledScores().filter((row) => row.game?.slug === slug);

const inWeek = (played, today) => {
  if (!played) return false;
  const start = mondayOn(today);
  return played >= start && played <= addIsoDays(start, 6);
};

const stripMine = (entries) => (entries || []).map((entry) => (
  entry?.mine ? { ...entry, mine: false } : entry
));

const insertDaily = (entries, guest, game) => {
  const basis = basisOf(game, guest);
  const direction = directionOf(game, guest);
  const without = stripMine(entries).filter((entry) => !entry.local);
  return rerank([...without, guest], (entry) => dailyValue(entry, basis), direction);
};

const insertSummary = (entries, guest, game, kind) => {
  if (!guest) return stripMine(entries).filter((entry) => !entry.local);
  const basis = basisOf(game, guest);
  const direction = directionOf(game, guest);
  const without = stripMine(entries).filter((entry) => !entry.local);
  return rerank(
    [...without, guest],
    (entry) => summaryValue(entry, basis, kind),
    direction
  );
};

const insertScoreRows = (entries, rows, game) => {
  const basis = basisOf(game, rows[0]);
  const direction = directionOf(game, rows[0]);
  const without = stripMine(entries).filter((entry) => !entry.local);
  const guests = rows.map((row) => dailyEntryFrom(row, game));
  return rerank([...without, ...guests], (entry) => dailyValue(entry, basis), direction);
};

const mineFrom = (entries) => (entries || []).find((entry) => entry.mine) || null;

const mergeBoardGame = (board, scores, today, category = 'all') => {
  if (!board?.slug) return board;
  const matched = scores.filter((row) => row.game?.slug === board.slug);
  const rows = board.slug === 'songless' ? projectSongless(matched, category) : matched;
  if (!rows.length) return board;
  const todayRows = rows.filter((row) => row.played_on === today);
  const weekRows = rows.filter((row) => inWeek(row.played_on, today));
  const dailyGuest = todayRows[0] ? dailyEntryFrom(todayRows[0], board) : null;
  const weekSummary = summaryFrom(weekRows, board, board.rank_basis === 'guesses' ? 'week-avg' : 'week-total');
  const allSummary = summaryFrom(rows, board, 'all');
  const dailyEntries = dailyGuest
    ? insertDaily(board.daily_entries || board.entries || [], dailyGuest, board)
    : stripMine(board.daily_entries || board.entries || []).filter((entry) => !entry.local);
  const weeklyScores = weekRows.length
    ? insertScoreRows(board.weekly_scores || board.weekly_entries || [], weekRows, board)
    : stripMine(board.weekly_scores || []).filter((entry) => !entry.local);
  const weeklyEntries = weekRows.length
    ? insertScoreRows(board.weekly_entries || [], weekRows, board)
    : stripMine(board.weekly_entries || []).filter((entry) => !entry.local);
  const weekKind = board.rank_basis === 'guesses' ? 'week-avg' : 'week-total';
  const weeklyLeaderboard = insertSummary(board.weekly_leaderboard || [], weekSummary, board, weekKind);
  const allTimeScores = insertScoreRows(board.all_time_scores || board.all_time_entries || [], rows, board);
  const allTimeEntries = insertScoreRows(board.all_time_entries || [], rows, board);
  const allTimeLeaderboard = insertSummary(board.all_time_leaderboard || [], allSummary, board, 'all');
  const customEntries = rows.length
    ? insertScoreRows(board.custom_entries || [], rows, board)
    : stripMine(board.custom_entries || []).filter((entry) => !entry.local);
  const dailyMine = mineFrom(dailyEntries);
  const weekMine = mineFrom(weeklyLeaderboard) || mineFrom(weeklyScores);
  const allMine = mineFrom(allTimeLeaderboard) || mineFrom(allTimeScores);
  const customMine = mineFrom(customEntries);
  return {
    ...board,
    entries: dailyEntries,
    daily_entries: dailyEntries,
    weekly_entries: weeklyEntries,
    weekly_scores: weeklyScores,
    weekly_leaderboard: weeklyLeaderboard,
    all_time_entries: allTimeEntries,
    all_time_scores: allTimeScores,
    all_time_leaderboard: allTimeLeaderboard,
    custom_entries: customEntries,
    daily_rank: dailyMine?.rank ?? null,
    weekly_rank: weekMine?.rank ?? null,
    all_time_rank: allMine?.rank ?? null,
    custom_rank: customMine?.rank ?? null,
    weekly_score: weekMine?.total ?? weekMine?.score ?? weekMine?.average ?? null,
    all_time_score: allMine?.weighted ?? allMine?.average ?? allMine?.score ?? null,
    all_time_average: allMine?.average ?? null,
    all_time_multiplier: allMine?.multiplier ?? null,
    all_time_weighted: allMine?.weighted ?? null,
  };
};

const mergeStanding = (standing, board) => {
  if (!standing?.slug) return standing;
  if (!board || board.slug !== standing.slug) return standing;
  return {
    ...standing,
    daily_rank: board.daily_rank,
    weekly_rank: board.weekly_rank,
    all_time_rank: board.all_time_rank,
    custom_rank: board.custom_rank,
  };
};

export const mergeGuestIntoBoard = (payload, now = new Date(), category = 'all') => {
  if (!payload) return payload;
  const scores = enabledScores();
  if (!scores.length) return payload;
  const today = isoInZone(now, clientTimezone());
  const board = payload.board ? mergeBoardGame(payload.board, scores, today, category) : payload.board;
  const standings = Array.isArray(payload.standings)
    ? payload.standings.map((row) => {
      if (board && row.slug === board.slug) return mergeStanding(row, board);
      const gameScores = scores.filter((score) => score.game?.slug === row.slug);
      if (!gameScores.length) return row;
      const stub = mergeBoardGame({
        slug: row.slug,
        rank_basis: row.rank_basis,
        sort_direction: row.sort_direction || (LOWER_SCORE.has(row.slug) ? 'lower' : 'higher'),
        daily_entries: [],
        weekly_leaderboard: [],
        all_time_leaderboard: [],
      }, gameScores, today, row.slug === 'songless' ? 'all' : category);
      return mergeStanding(row, stub);
    })
    : payload.standings;
  return { ...payload, board, standings };
};

const presentMine = (entry) => {
  if (!entry) return null;
  return {
    user_id: entry.user_id,
    score_id: entry.local ? null : entry.score_id,
    handle: entry.handle,
    display_name: entry.display_name,
    portrait_url: entry.portrait_url,
    rank: entry.rank,
    score: entry.score,
    guesses: entry.guesses,
    solved: entry.solved,
    best: entry.best,
    average: entry.average,
    total: entry.total,
    layout: entry.layout,
    snippet: entry.snippet || '',
    songless_total: entry.songless_total === true,
    genres_filed: entry.genres_filed == null ? null : Number(entry.genres_filed),
    mine: true,
    local: entry.local === true,
  };
};

const presentLeader = (entry) => {
  if (!entry) return null;
  return {
    user_id: entry.user_id,
    score_id: entry.local ? null : entry.score_id,
    handle: entry.handle,
    display_name: entry.display_name,
    portrait_url: entry.portrait_url,
    rank: entry.rank,
    score: entry.score,
    guesses: entry.guesses,
    solved: entry.solved,
    best: entry.best,
    average: entry.average,
    total: entry.total,
    layout: entry.layout,
    snippet: entry.snippet || '',
    songless_total: entry.songless_total === true,
    genres_filed: entry.genres_filed == null ? null : Number(entry.genres_filed),
    mine: entry.mine === true,
    local: entry.local === true,
  };
};

const glanceMineFor = (rows, gameMeta, today, period) => {
  const filtered = period === 'today'
    ? rows.filter((row) => row.played_on === today)
    : period === 'week'
      ? rows.filter((row) => inWeek(row.played_on, today))
      : rows;
  if (!filtered.length) return null;
  if (period === 'today') return dailyEntryFrom(filtered[0], gameMeta);
  const kind = period === 'week' && gameMeta?.rank_basis !== 'guesses' ? 'week-total' : 'all';
  return summaryFrom(filtered, gameMeta, kind);
};

const rankPeriodPool = (draft, leaders, gameMeta, kind) => {
  if (!draft) return [];
  const basis = basisOf(gameMeta, draft);
  const direction = directionOf(gameMeta, draft);
  const valueOf = kind === 'today'
    ? (entry) => dailyValue(entry, basis)
    : (entry) => summaryValue(entry, basis, kind);
  const pool = [
    ...(leaders || []).filter((entry) => !entry.local && !entry.mine).map((entry) => ({ ...entry, mine: false })),
    draft,
  ];
  return rerank(pool, valueOf, direction);
};

const fillGlanceBundle = (bundle, rows, gameMeta, today, rankBasis) => {
  const base = bundle || {
    ranks: { today: null, week: null, all: null },
    players: { today: 0, week: 0, all: 0 },
    leaders: { today: [], week: [], all: [] },
    mine: { today: null, week: null, all: null },
  };
  const leaders = { ...(base.leaders || { today: [], week: [], all: [] }) };
  const mine = { today: null, week: null, all: null };
  const ranks = { ...(base.ranks || {}) };
  const players = { ...(base.players || {}) };
  for (const period of ['today', 'week', 'all']) {
    const kind = period === 'today' ? 'today' : period === 'week' && rankBasis !== 'guesses' ? 'week-total' : 'all';
    const draft = glanceMineFor(rows, gameMeta, today, period);
    if (!draft) {
      mine[period] = null;
      leaders[period] = (leaders[period] || []).map((entry) => (entry?.mine ? { ...entry, mine: false } : entry));
      continue;
    }
    const serverPlayers = Number(players[period]) || 0;
    players[period] = serverPlayers + 1;
    const rankedPool = rankPeriodPool(draft, leaders[period], gameMeta, kind === 'today' ? 'today' : kind);
    const ranked = rankedPool.find((entry) => entry.mine) || null;
    if (ranked && ranked.rank > 3) ranked.rank = serverPlayers + 1;
    mine[period] = presentMine(ranked);
    leaders[period] = rankedPool.slice(0, 3).map(presentLeader);
    ranks[period] = ranked?.rank ?? null;
  }
  return {
    ...base,
    ranks,
    players,
    leaders,
    mine,
  };
};

const mergeGlanceRow = (row, scores, today) => {
  const matched = scores.filter((score) => score.game?.slug === row.slug);
  if (!matched.length) return row;
  const gameMeta = {
    slug: row.slug,
    rank_basis: row.rank_basis,
    guess_cap: row.guess_cap,
    sort_direction: row.sort_direction || (LOWER_SCORE.has(row.slug) ? 'lower' : 'higher'),
  };
  const rowsFor = (category) => (
    row.slug === 'songless' ? projectSongless(matched, category) : matched
  );
  const global = fillGlanceBundle(
    row.global || {
      ranks: row.global_rank,
      players: row.players,
      leaders: { today: [], week: [], all: [] },
      mine: { today: null, week: null, all: null },
    },
    rowsFor(row.slug === 'songless' ? 'all' : ''),
    gameMeta,
    today,
    row.rank_basis
  );
  let boards = row.boards;
  if (row.slug === 'songless' && boards) {
    boards = Object.fromEntries(Object.entries(boards).map(([id, pack]) => {
      const projected = rowsFor(id);
      if (!projected.length) return [id, pack];
      return [id, {
        ...pack,
        global: fillGlanceBundle(pack?.global, projected, gameMeta, today, row.rank_basis),
      }];
    }));
  }
  return {
    ...row,
    players: global.players,
    global_rank: global.ranks,
    global,
    boards,
  };
};

export const mergeGuestIntoGlance = (rows, now = new Date()) => {
  if (!Array.isArray(rows)) return rows;
  const scores = enabledScores();
  if (!scores.length) return rows;
  const today = isoInZone(now, clientTimezone());
  return rows.map((row) => mergeGlanceRow(row, scores, today));
};
