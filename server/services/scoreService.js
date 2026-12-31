const { isDbHealthy, query, withTransaction } = require('../db');
const blockQueries = require('../queries/blockQueries');
const scoreQueries = require('../queries/scoreQueries');
const { parsePaste, parsePasteResults, songless } = require('../parsers');
const { puzzleDate } = require('../parsers/puzzleDate');
const { normalizeImageUrl } = require('../utils/imageUrl');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const PASTE_LIMIT = 8000;
const DAILY_SCORE_SOURCE = 'daily_score';
const SOURCE_PATTERN = /^[a-z0-9._:-]{1,253}$/;

const readSource = (value) => {
  if (typeof value !== 'string') return DAILY_SCORE_SOURCE;
  const trimmed = value.trim().toLowerCase();
  return SOURCE_PATTERN.test(trimmed) ? trimmed : DAILY_SCORE_SOURCE;
};

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const run = (client, text, params) => {
  if (client) return client.query(text, params);
  return query(text, params);
};

const one = async (client, text, params) => {
  const result = await run(client, text, params);
  return result.rows[0] || null;
};

const assignRanks = (rows, direction) => {
  const byGroup = new Map();
  for (const row of rows) {
    const groupId = Number(row.group_id);
    const list = byGroup.get(groupId) || [];
    list.push({
      score_id: Number(row.score_id),
      value: Number(row.value),
      filed: row.filed == null || Number.isNaN(Number(row.filed)) ? null : Number(row.filed),
    });
    byGroup.set(groupId, list);
  }
  const ranks = new Map();
  for (const [groupId, list] of byGroup) {
    const sorted = [...list].sort((a, b) => {
      if (a.value !== b.value) return direction === 'lower' ? a.value - b.value : b.value - a.value;
      if (a.filed != null && b.filed != null && a.filed !== b.filed) return b.filed - a.filed;
      return a.score_id - b.score_id;
    });
    let rank = 0;
    let seen = 0;
    let last = null;
    for (const row of sorted) {
      seen += 1;
      const shares = last && row.value === last.value && row.filed == null && last.filed == null;
      if (!shares) rank = seen;
      last = row;
      ranks.set(`${groupId}:${row.score_id}`, rank);
    }
  }
  return ranks;
};

const readPaste = (paste) => {
  if (typeof paste !== 'string' || !paste.trim()) httpError(400, 'Paste a result');
  const trimmed = paste.trim();
  if (trimmed.length > PASTE_LIMIT) httpError(400, 'Paste is too long');
  return trimmed;
};

const recognizeParsed = async (client, userId, trimmed, parsed) => {
  requireDb();
  const game = await one(client, scoreQueries.findGameBySlug, [parsed.slug]);
  if (!game || game.active === false || game.active === 'f') httpError(400, 'Unrecognized result');
  if (game.rank_basis === 'score') {
    if (parsed.slug === 'travle' && parsed.solved === false) {
      if (parsed.score != null || parsed.guesses != null) httpError(400, 'Unrecognized result');
    } else {
      const score = Number(parsed.score);
      const hundredths = Math.round(score * 100);
      const wholeHundredths = Number.isFinite(score) && Math.abs(score * 100 - hundredths) < 1e-6;
      if (!wholeHundredths || score < 0 || parsed.guesses != null || !parsed.solved) {
        httpError(400, 'Unrecognized result');
      }
    }
  } else if (game.rank_basis === 'guesses') {
    if (parsed.score != null) httpError(400, 'Unrecognized result');
    const cap = Object.prototype.hasOwnProperty.call(game, 'guess_cap') ? game.guess_cap : 6;
    if (cap == null) {
      if (!Number.isInteger(parsed.guesses) || parsed.guesses < 1 || parsed.guesses > 9999) {
        httpError(400, 'Unrecognized result');
      }
      if (parsed.slug === 'redactle') {
        if (!Number.isInteger(parsed.duration_seconds) || parsed.duration_seconds < 0) {
          httpError(400, 'Unrecognized result');
        }
        if (!Number.isInteger(parsed.hints) || parsed.hints < 0) {
          httpError(400, 'Unrecognized result');
        }
      } else if (parsed.hints != null && (!Number.isInteger(parsed.hints) || parsed.hints < 0)) {
        httpError(400, 'Unrecognized result');
      }
    } else if (parsed.solved) {
      if (!Number.isInteger(parsed.guesses) || parsed.guesses < 1 || parsed.guesses > Number(cap)) {
        httpError(400, 'Unrecognized result');
      }
    } else if (parsed.guesses != null) {
      httpError(400, 'Unrecognized result');
    }
  } else {
    httpError(400, 'Unrecognized result');
  }
  if (!Number.isInteger(parsed.puzzle_number) || parsed.puzzle_number < 0) {
    httpError(400, 'Unrecognized result');
  }
  let category = '';
  if (game.slug === 'songless') {
    category = typeof parsed.category === 'string' ? parsed.category.trim().toLowerCase() : '';
    if (!songless.ids.has(category)) httpError(400, 'Unrecognized result');
  } else if (parsed.category) {
    httpError(400, 'Unrecognized result');
  }
  let destinations = [];
  if (userId) {
    const listed = await run(client, scoreQueries.listDestinations, [userId, parsed.slug]);
    destinations = listed.rows.map((row) => ({
      group_id: row.group_id,
      name: row.name,
    }));
  }
  return {
    trimmed,
    parsed: {
      ...parsed,
      category,
      snippet: String(parsed.snippet || '').slice(0, 2000),
    },
    game,
    destinations,
  };
};

const recognize = async (client, userId, paste, now, timezone = 'UTC', parsedOverride = null) => {
  const trimmed = readPaste(paste);
  const parsed = parsedOverride || parsePaste(trimmed, { now, timezone });
  if (!parsed) httpError(400, 'Unrecognized result');
  return recognizeParsed(client, userId, trimmed, parsed);
};

const playedOnOf = (parsed, game, now) => (
  (/^\d{4}-\d{2}-\d{2}$/.test(parsed.played_on) ? parsed.played_on : null)
  || puzzleDate(game.slug, parsed.puzzle_number)
  || now.toISOString().slice(0, 10)
);

const presentBody = (recognized, now) => {
  const body = present(
    recognized,
    recognized.destinations.map((group) => ({
      group_id: group.group_id,
      name: group.name,
    }))
  );
  body.played_on = playedOnOf(recognized.parsed, recognized.game, now);
  return body;
};

const present = (recognized, groups) => ({
  game: {
    game_id: recognized.game.game_id,
    slug: recognized.game.slug,
    name: recognized.game.name,
    rank_basis: recognized.game.rank_basis,
    board: recognized.game.board,
    sort_direction: recognized.game.sort_direction,
    ...(recognized.game.guess_cap !== undefined
      ? { guess_cap: recognized.game.guess_cap == null ? null : Number(recognized.game.guess_cap) }
      : {}),
  },
  puzzle_number: recognized.parsed.puzzle_number,
  score: recognized.parsed.score,
  guesses: recognized.parsed.guesses,
  solved: recognized.parsed.solved,
  duration_seconds: recognized.parsed.duration_seconds ?? null,
  hints: recognized.parsed.hints ?? null,
  category: recognized.parsed.category || '',
  snippet: recognized.parsed.snippet,
  groups,
});

const preview = async (userId, paste, now = new Date(), timezone = 'UTC') => {
  const trimmed = readPaste(paste);
  const batch = parsePasteResults(trimmed, { now, timezone });
  if (!batch?.length) httpError(400, 'Unrecognized result');
  if (batch.length === 1) {
    const recognized = await recognize(null, userId, trimmed, now, timezone, batch[0]);
    return presentBody(recognized, now);
  }
  const recognized = [];
  for (const parsed of batch) {
    recognized.push(await recognize(null, userId, trimmed, now, timezone, parsed));
  }
  const body = presentBody(recognized[0], now);
  body.results = recognized.map((row) => presentBody(row, now));
  return body;
};

const loadBoard = async (client, game, parsed, groupIds) => {
  if (!groupIds.length) return [];
  if (game.rank_basis === 'guesses') {
    const listed = await run(client, scoreQueries.listPuzzleBoard, [game.game_id, parsed.puzzle_number, groupIds]);
    return listed.rows;
  }
  const listed = await run(client, scoreQueries.listDailyBoard, [game.game_id, groupIds]);
  return listed.rows;
};

const pickGroups = (destinations, groupIds) => {
  if (!Array.isArray(groupIds)) return destinations;
  const wanted = new Set(
    groupIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
  );
  return destinations.filter((group) => wanted.has(Number(group.group_id)));
};

const CAPTION_LIMIT = 280;

const readCaption = (value) => {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') httpError(400, 'Caption is too long');
  const caption = value.trim();
  if (!caption) return null;
  if (caption.length > CAPTION_LIMIT) httpError(400, 'Caption is too long');
  return caption;
};

const storeCaption = async (client, row, userId, caption) => {
  if (!caption || !row) return row;
  const saved = await one(client, scoreQueries.setScoreCaption, [row.score_id, userId, caption]);
  return { ...row, caption: saved?.caption || caption };
};

const confirmOne = async (userId, recognized, now, groupIds, timezone, picture, options = {}) => {
  const { trimmed, parsed, game } = recognized;
  const destinations = pickGroups(recognized.destinations, groupIds);
  const playedOn = playedOnOf(parsed, game, now);
  const saved = await withTransaction(async (client) => {
    const row = await one(client, scoreQueries.upsertScore, [
      userId,
      game.game_id,
      parsed.puzzle_number,
      trimmed,
      parsed.snippet,
      parsed.score,
      parsed.guesses,
      parsed.solved,
      playedOn,
      parsed.duration_seconds ?? null,
      parsed.hints ?? null,
      parsed.category || '',
      '[]',
      readSource(options.source),
    ]);
    if (!row) httpError(409, "you've already uploaded this score");
    if (picture) {
      await run(client, scoreQueries.setScoreImage, [row.score_id, userId, picture]);
    }
    const filed = await storeCaption(client, row, userId, options.caption);
    await run(client, scoreQueries.deletePublications, [row.score_id]);
    for (const group of destinations) {
      await run(client, scoreQueries.insertPublication, [row.score_id, group.group_id]);
    }
    const board = await loadBoard(
      client,
      game,
      parsed,
      destinations.map((group) => group.group_id)
    );
    const history = await run(client, scoreQueries.listUserGameScores, [
      userId,
      game.game_id,
      parsed.category || '',
    ]);
    return { row: filed, board, history: history.rows };
  });
  const ranks = assignRanks(saved.board, game.sort_direction);
  const posted = present(
    { ...recognized, destinations },
    destinations.map((group) => ({
      group_id: group.group_id,
      name: group.name,
      rank: ranks.get(`${Number(group.group_id)}:${Number(saved.row.score_id)}`) ?? null,
    }))
  );
  posted.score_id = Number(saved.row.score_id);
  posted.image_url = picture;
  posted.caption = saved.row.caption || null;
  posted.source = saved.row.source || readSource(options.source);
  posted.personal = personalRecord(
    { ...saved.row, played_on: playedOn, score: parsed.score, guesses: parsed.guesses, solved: parsed.solved },
    saved.history.filter((row) => Number(row.score_id) !== Number(saved.row.score_id)),
    game,
    timezone,
    now
  );
  try {
    const listed = await query(scoreQueries.listGlobalRows, [safeZone(timezone), null]);
    const visible = await rowsVisibleTo(listed.rows, userId);
    const filtered = rowsForBoard(visible, 'none', songless.podiumCategory);
    const standings = buildStandings(filtered, userId, null);
    const mine = standings.board(0, {
      slug: game.slug,
      name: game.name,
      enabled: true,
      board: game.board,
      rank_basis: game.rank_basis,
      guess_cap: game.guess_cap,
      min_entries: game.min_entries,
    });
    const entry = (mine?.daily_entries || []).find((row) => row.mine);
    posted.global_rank = entry?.rank ?? null;
  } catch (err) {
    console.error('Global rank failed:', err.message);
    posted.global_rank = null;
  }
  posted.trophies_awarded = [];
  if (options.awardTrophies !== false) {
    try {
      const trophyService = require('./trophyService');
      posted.trophies_awarded = await trophyService.evaluateAfterScore({
        userId,
        scoreId: posted.score_id,
        playedOn,
        game,
        category: parsed.category || '',
        saved: {
          score: parsed.score,
          guesses: parsed.guesses,
          solved: parsed.solved,
          score_id: posted.score_id,
        },
        historySansCurrent: saved.history.filter((row) => Number(row.score_id) !== Number(saved.row.score_id)),
        timezone,
        hints: parsed.hints,
        now,
      });
    } catch (err) {
      console.error('Trophy award failed:', err.message);
      posted.trophies_awarded = [];
    }
  }
  if (options.notify !== false) {
    try {
      await require('./newsService').refreshGlobalTopNotice();
    } catch (err) {
      console.error('Top story notice failed:', err.message);
    }
    try {
      const pushService = require('./pushService');
      await pushService.notifyScore({
        userId,
        gameName: game.name,
        groups: destinations,
      });
    } catch (err) {
      console.error('Crown push failed:', err.message);
    }
    try {
      require('../socket').joinUnlocked(userId);
    } catch (err) {
      console.error('Parlor room join failed:', err.message);
    }
    try {
      await require('./parlorService').noteStandings({
        userId,
        game,
        groups: destinations,
      });
    } catch (err) {
      console.error('Standings note failed:', err.message);
    }
  }
  await noteCaptionMentions(userId, posted, game, options.caption);
  return posted;
};

const noteCaptionMentions = async (userId, posted, game, caption) => {
  if (!caption || !posted?.score_id) return;
  try {
    await require('./feedService').syncCaptionMentions(userId, {
      score_id: posted.score_id,
      game_name: game?.name || null,
      puzzle_number: posted.puzzle_number,
    }, caption);
  } catch (err) {
    console.error('Caption mention failed:', err.message);
  }
};

const parseGenres = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return [];
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const genreEntry = (parsed) => ({
  category: parsed.category,
  score: parsed.score,
  snippet: parsed.snippet || '',
  solved: parsed.solved !== false,
});

const joinedSnippet = (genres) => genres
  .map((genre) => genre.snippet)
  .filter(Boolean)
  .join('\n')
  .slice(0, 2000);

const historyForGenre = (rows, genreId, scoreId) => rows.flatMap((row) => {
  if (Number(row.score_id) === Number(scoreId)) return [];
  const match = parseGenres(row.genres).find((genre) => genre.category === genreId);
  if (!match) return [];
  return [{
    score_id: row.score_id,
    played_on: row.played_on,
    puzzle_number: row.puzzle_number,
    score: Number(match.score),
    solved: match.solved !== false,
    category: genreId,
  }];
});

const confirmSongless = async (userId, recognized, trimmed, now, groupIds, timezone, picture, options = {}) => {
  const game = recognized[0].game;
  const parsed = recognized[0].parsed;
  const destinations = pickGroups(recognized[0].destinations, groupIds);
  const playedOn = playedOnOf(parsed, game, now);
  const incoming = recognized.map((row) => genreEntry(row.parsed));
  const saved = await withTransaction(async (client) => {
    let row = await one(client, scoreQueries.findSonglessScore, [userId, game.game_id, parsed.puzzle_number]);
    let updated = Boolean(row);
    if (!row) {
      row = await one(client, scoreQueries.upsertScore, [
        userId,
        game.game_id,
        parsed.puzzle_number,
        trimmed,
        joinedSnippet(incoming),
        incoming[0].score,
        null,
        true,
        playedOn,
        null,
        null,
        '',
        JSON.stringify(incoming),
        readSource(options.source),
      ]);
      if (!row) {
        row = await one(client, scoreQueries.findSonglessScore, [userId, game.game_id, parsed.puzzle_number]);
        updated = true;
      }
    }
    if (!row) httpError(409, "you've already uploaded this score");
    let added = incoming;
    if (updated) {
      const existing = parseGenres(row.genres);
      if (!existing.length && row.category) {
        existing.push({
          category: row.category,
          score: row.score == null ? null : Number(row.score),
          snippet: row.snippet || '',
          solved: row.solved !== false,
        });
      }
      const have = new Set(existing.map((genre) => genre.category));
      added = incoming.filter((genre) => genre.category && !have.has(genre.category));
      if (!added.length) httpError(409, "you've already uploaded this score");
      const genres = [...existing, ...added];
      row = await one(client, scoreQueries.appendSonglessGenres, [
        row.score_id,
        userId,
        JSON.stringify(genres),
        joinedSnippet(genres),
      ]);
    }
    if (picture) {
      await run(client, scoreQueries.setScoreImage, [row.score_id, userId, picture]);
    }
    row = await storeCaption(client, row, userId, options.caption);
    if (!updated) {
      await run(client, scoreQueries.deletePublications, [row.score_id]);
      for (const group of destinations) {
        await run(client, scoreQueries.insertPublication, [row.score_id, group.group_id]);
      }
    }
    const history = await run(client, scoreQueries.listSonglessScores, [userId, game.game_id]);
    return { row, added, updated, history: history.rows };
  });
  const primary = saved.added.find((genre) => genre.category === songless.defaultCategory) || saved.added[0];
  const primaryRecognized = recognized.find((row) => row.parsed.category === primary.category) || recognized[0];
  const posted = present(
    { ...primaryRecognized, destinations },
    destinations.map((group) => ({ group_id: group.group_id, name: group.name }))
  );
  posted.score_id = Number(saved.row.score_id);
  posted.image_url = picture;
  posted.caption = saved.row.caption || null;
  posted.source = saved.row.source || readSource(options.source);
  posted.updated = saved.updated;
  posted.snippet = saved.row.snippet;
  posted.score = primary.score;
  posted.category = primary.category;
  posted.personal = personalRecord(
    {
      ...saved.row,
      played_on: playedOn,
      score: primary.score,
      guesses: null,
      solved: true,
    },
    historyForGenre(saved.history, primary.category, saved.row.score_id),
    game,
    timezone,
    now
  );
  try {
    const listed = await query(scoreQueries.listGlobalRows, [safeZone(timezone), null]);
    const visible = await rowsVisibleTo(listed.rows, userId);
    const filtered = rowsForBoard(visible, 'none', songless.podiumCategory);
    const standings = buildStandings(filtered, userId, null);
    const mine = standings.board(0, {
      slug: game.slug,
      name: game.name,
      enabled: true,
      board: game.board,
      rank_basis: game.rank_basis,
      guess_cap: game.guess_cap,
      min_entries: game.min_entries,
    });
    const entry = (mine?.daily_entries || []).find((row) => row.mine);
    posted.global_rank = entry?.rank ?? null;
  } catch (err) {
    console.error('Global rank failed:', err.message);
    posted.global_rank = null;
  }
  const awarded = [];
  if (options.awardTrophies !== false) {
    try {
      const trophyService = require('./trophyService');
      for (const genre of saved.added) {
        const gained = await trophyService.evaluateAfterScore({
          userId,
          scoreId: posted.score_id,
          playedOn,
          game,
          category: genre.category,
          saved: {
            score: genre.score,
            guesses: null,
            solved: true,
            score_id: posted.score_id,
          },
          historySansCurrent: historyForGenre(saved.history, genre.category, posted.score_id),
          timezone,
          hints: null,
          now,
        });
        awarded.push(...(gained || []));
      }
    } catch (err) {
      console.error('Trophy award failed:', err.message);
    }
  }
  const seen = new Set();
  posted.trophies_awarded = awarded.filter((row) => {
    const key = `${row?.trophy_id}:${row?.game_id || ''}:${row?.played_on || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!saved.updated && options.notify !== false) {
    try {
      await require('./newsService').refreshGlobalTopNotice();
    } catch (err) {
      console.error('Top story notice failed:', err.message);
    }
    try {
      const pushService = require('./pushService');
      await pushService.notifyScore({
        userId,
        gameName: game.name,
        groups: destinations,
      });
    } catch (err) {
      console.error('Crown push failed:', err.message);
    }
    try {
      require('../socket').joinUnlocked(userId);
    } catch (err) {
      console.error('Parlor room join failed:', err.message);
    }
    try {
      await require('./parlorService').noteStandings({
        userId,
        game,
        groups: destinations,
      });
    } catch (err) {
      console.error('Standings note failed:', err.message);
    }
  }
  await noteCaptionMentions(userId, posted, game, options.caption);
  return posted;
};

const confirm = async (userId, paste, now = new Date(), groupIds, timezone = 'UTC', imageUrl, options = {}) => {
  const picture = normalizeImageUrl(imageUrl);
  const caption = readCaption(options.caption);
  const trimmed = readPaste(paste);
  const batch = parsePasteResults(trimmed, { now, timezone });
  if (!batch?.length) httpError(400, 'Unrecognized result');
  if (batch[0]?.slug === 'songless') {
    const recognized = [];
    for (const parsed of batch) {
      recognized.push(await recognize(null, userId, trimmed, now, timezone, parsed));
    }
    return confirmSongless(userId, recognized, trimmed, now, groupIds, timezone, picture, { ...options, caption });
  }
  if (batch.length === 1) {
    const recognized = await recognize(null, userId, trimmed, now, timezone, batch[0]);
    return confirmOne(userId, recognized, now, groupIds, timezone, picture, { ...options, caption });
  }
  const posted = [];
  for (const parsed of batch) {
    const recognized = await recognize(null, userId, trimmed, now, timezone, parsed);
    posted.push(await confirmOne(
      userId,
      recognized,
      now,
      groupIds,
      timezone,
      picture,
      { ...options, caption, notify: options.notify !== false && posted.length === 0 }
    ));
  }
  return {
    ...posted[0],
    results: posted,
    trophies_awarded: posted.flatMap((row) => row.trophies_awarded || []),
  };
};

const IMPORT_LIMIT = 200;

const importPastes = async (userId, pastes, timezone = 'UTC', now = new Date()) => {
  if (!Array.isArray(pastes)) httpError(400, 'Paste a result');
  if (pastes.length > IMPORT_LIMIT) httpError(400, 'Too many scores');
  let saved = 0;
  let skipped = 0;
  const scoreIds = [];
  for (const paste of pastes) {
    if (typeof paste !== 'string' || !paste.trim()) {
      skipped += 1;
      continue;
    }
    try {
      const posted = await confirm(userId, paste, now, [], timezone, null, { notify: false, awardTrophies: false });
      saved += 1;
      if (posted?.score_id && !posted.updated) scoreIds.push(Number(posted.score_id));
    } catch (err) {
      if (err.status === 409) {
        skipped += 1;
        continue;
      }
      throw err;
    }
  }
  return { saved, skipped, score_ids: scoreIds };
};

const isFlag = (value) => value === true || value === 't';

const isToday = (row) => isFlag(row.logged_today);

const inWeek = (row) => (row.logged_this_week == null ? true : isFlag(row.logged_this_week));

const betterPlayer = (current, candidate, direction) => {
  if (!current) return candidate;
  if (candidate.value === current.value) {
    return candidate.score_id > current.score_id ? candidate : current;
  }
  if (direction === 'lower') return candidate.value < current.value ? candidate : current;
  return candidate.value > current.value ? candidate : current;
};

const isoDay = (value) => {
  if (value == null || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${value.getFullYear()}-${month}-${day}`;
  }
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
};

const laterStamp = (current, next) => {
  if (!next) return current || null;
  if (!current) return next;
  return new Date(next).getTime() > new Date(current).getTime() ? next : current;
};

const MISS_GUESSES = 7;

const missGuesses = (row) => {
  const cap = Number(row?.guess_cap);
  if (Number.isInteger(cap) && cap > 0) return cap + 1;
  return MISS_GUESSES;
};
// Above the stored guess cap, so a Redactle give-up sorts after every solve.
const GIVE_UP_RANK = 10000;

const isSolvedGuess = (row) => {
  if (row.solved === false || row.solved === 'f') return false;
  return row.guesses != null && !Number.isNaN(Number(row.guesses));
};

const attemptGuesses = (row) => {
  if (row.guesses != null && !Number.isNaN(Number(row.guesses))) return Number(row.guesses);
  return missGuesses(row);
};

// A thin week is penalized so one sharp score cannot own a long board.
// 50% through 75% uses 1.25, the step between 1.5 and 1.
const consistencyMultiplier = (ratio) => {
  if (ratio > 0.75) return 1;
  if (ratio >= 0.5) return 1.25;
  if (ratio >= 0.25) return 1.5;
  return 2;
};

const daysInclusive = (from, to) => {
  if (!from || !to || to < from) return 1;
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 1;
  return Math.max(1, Math.round((end - start) / 86400000) + 1);
};

const mondayOn = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const delta = weekday === 0 ? 6 : weekday - 1;
  date.setUTCDate(date.getUTCDate() - delta);
  return date.toISOString().slice(0, 10);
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

const comparableValue = (row, basis) => {
  if (basis === 'guesses') {
    if (row.solved === false || row.solved === 'f') return null;
    if (row.guesses == null || Number.isNaN(Number(row.guesses))) return null;
    return Number(row.guesses);
  }
  if (row.score == null || Number.isNaN(Number(row.score))) return null;
  return Number(row.score);
};

const personalRecord = (saved, others, game, timezone, now) => {
  const basis = game.rank_basis === 'guesses' ? 'guesses' : 'score';
  const direction = game.sort_direction === 'lower' || basis === 'guesses' ? 'lower' : 'higher';
  const mine = comparableValue(saved, basis);
  if (mine == null) return { best_week: false, best_all: false };
  const beats = (pool) => pool.every((row) => {
    const value = comparableValue(row, basis);
    if (value == null) return true;
    return direction === 'lower' ? mine < value : mine > value;
  });
  const today = isoInZone(now, timezone);
  const start = mondayOn(today);
  const end = addIsoDays(start, 6);
  const played = isoDay(saved.played_on);
  const inWeekSpan = (day) => Boolean(day) && day >= start && day <= end;
  return {
    best_all: beats(others),
    best_week: inWeekSpan(played) && beats(others.filter((row) => inWeekSpan(isoDay(row.played_on)))),
  };
};

const firstIso = (rows, field) => {
  for (const row of rows) {
    const day = isoDay(row[field]);
    if (day) return day;
  }
  return '';
};

const earliestPlayed = (rows) => {
  const days = rows.map((row) => isoDay(row.played_on)).filter(Boolean).sort();
  return days[0] || '';
};

// The attempt window starts when the game was turned on, or on the first
// filed score when that score is older. It does not start at the group charter,
// and older scores stay on the board.
const gameStart = (rows) => {
  const opened = firstIso(rows, 'game_on');
  const firstScore = earliestPlayed(rows);
  if (opened && firstScore) return opened < firstScore ? opened : firstScore;
  return opened || firstScore || firstIso(rows, 'group_on');
};

const laterDay = (left, right) => {
  if (!left) return right;
  if (!right) return left;
  return left > right ? left : right;
};

const possibleDays = (rows, kind, range) => {
  const today = firstIso(rows, 'today_on');
  const opened = gameStart(rows);
  if (kind === 'today') return 1;
  if (kind === 'week') {
    if (!today) return 7;
    const start = laterDay(mondayOn(today), opened);
    if (start > today) return 1;
    return daysInclusive(start, today);
  }
  if (kind === 'all') {
    if (opened && today) {
      if (opened > today) return 1;
      return daysInclusive(opened, today);
    }
    const days = [...new Set(rows.map((row) => isoDay(row.played_on)).filter(Boolean))].sort();
    if (days.length >= 2) return daysInclusive(days[0], days[days.length - 1]);
    return Math.max(1, days.length);
  }
  if (kind === 'custom' && range?.from) {
    const end = range.to || range.from;
    const cap = today && today < end ? today : end;
    const start = laterDay(range.from, opened);
    if (cap < start) return 1;
    return daysInclusive(start, cap);
  }
  return 1;
};

const singleCustomDay = (range) => Boolean(range?.from) && (range.to || range.from) === range.from;

const wordleSummary = (rows, possible) => {
  const span = Math.max(1, Number(possible) || 1);
  const byUser = new Map();
  for (const row of rows) {
    const key = Number(row.user_id);
    const guesses = attemptGuesses(row);
    const solved = isSolvedGuess(row);
    const current = byUser.get(key);
    if (!current) {
      byUser.set(key, {
        row,
        sum: guesses,
        count: 1,
        best: solved ? guesses : null,
        updated_at: row.updated_at,
      });
    } else {
      current.sum += guesses;
      current.count += 1;
      if (solved && (current.best == null || guesses < current.best)) current.best = guesses;
      if (laterStamp(current.updated_at, row.updated_at) === row.updated_at) {
        current.row = row;
        current.updated_at = row.updated_at;
      }
    }
  }
  return [...byUser.values()].map((item) => {
    const average = item.sum / item.count;
    const factor = consistencyMultiplier(item.count / span);
    return {
      ...item.row,
      layout: 'summary',
      score_id: item.row.user_id,
      value: average * factor,
      average,
      multiplier: Math.round(factor * 1000) / 10,
      best: item.best,
      played: item.count,
      solves: item.count,
      guesses: null,
      solved: item.best != null,
      snippet: '',
      puzzle_number: null,
      updated_at: item.updated_at,
    };
  });
};

// All-time shares sit in 25-point bands. 90% or better adds nothing, so one miss
// in a long run is not a penalty. 75% up to 90% adds 25. Each quarter below that
// adds another 25, and under 25% stops at 200%.
const shareBucket = (ratio) => {
  if (ratio >= 0.9) return 1;
  if (ratio >= 0.75) return 1.25;
  if (ratio >= 0.5) return 1.5;
  if (ratio >= 0.25) return 1.75;
  return 2;
};

// Solved share of the days in the range. Give-ups stay out of the average.
// Week uses the raw shares. All time uses the 25-point bands.
const redactleSummary = (rows, possible, buckets = false) => {
  const span = Math.max(1, Number(possible) || 1);
  const byUser = new Map();
  for (const row of rows) {
    const solved = isSolvedGuess(row);
    const guesses = solved ? Number(row.guesses) : null;
    const key = Number(row.user_id);
    const current = byUser.get(key);
    if (!current) {
      byUser.set(key, {
        row,
        sum: guesses || 0,
        solves: solved ? 1 : 0,
        gaveUp: solved ? 0 : 1,
        best: guesses,
        updated_at: row.updated_at,
      });
    } else {
      if (solved) {
        current.sum += guesses;
        current.solves += 1;
        if (current.best == null || guesses < current.best) current.best = guesses;
      } else {
        current.gaveUp += 1;
      }
      if (laterStamp(current.updated_at, row.updated_at) === row.updated_at) {
        current.row = row;
        current.updated_at = row.updated_at;
      }
    }
  }
  return [...byUser.values()].map((item) => {
    const average = item.solves ? item.sum / item.solves : null;
    const attempts = item.solves + item.gaveUp;
    const attemptRatio = Math.min(1, attempts / span);
    const solveRatio = attempts ? item.solves / attempts : 0;
    const attemptFactor = item.solves
      ? (buckets ? shareBucket(attemptRatio) : span / attempts)
      : null;
    const solveFactor = item.solves
      ? (buckets ? shareBucket(solveRatio) : attempts / item.solves)
      : null;
    const factor = attemptFactor != null && solveFactor != null ? attemptFactor * solveFactor : null;
    return {
      ...item.row,
      layout: 'summary',
      score_id: item.row.user_id,
      value: factor == null ? GIVE_UP_RANK : average * factor,
      average,
      multiplier: factor == null ? null : Math.round(factor * 1000) / 10,
      attempt_percent: attemptFactor == null ? null : Math.round(attemptFactor * 1000) / 10,
      solve_percent: solveFactor == null ? null : Math.round(solveFactor * 1000) / 10,
      solved_percent: Math.round((item.solves / span) * 1000) / 10,
      best: item.best,
      played: attempts,
      gave_up: item.gaveUp,
      solves: item.solves,
      possible: span,
      guesses: null,
      solved: item.best != null,
      snippet: '',
      puzzle_number: null,
      updated_at: item.updated_at,
    };
  });
};

const summaryForGuesses = (rows, possible) => (
  rows[0]?.slug === 'redactle' || rows[0]?.slug === 'semantle'
    ? redactleSummary(rows, possible)
    : wordleSummary(rows, possible)
);

const wordleWeekValues = (rows) => summaryForGuesses(rows, possibleDays(rows, 'week')).map((row) => ({
  user_id: Number(row.user_id),
  value: row.value,
}));

const summarizeScores = (rows, mode) => {
  const byUser = new Map();
  for (const row of rows) {
    if (row.score == null || Number.isNaN(Number(row.score))) continue;
    const key = Number(row.user_id);
    const score = Number(row.score);
    const current = byUser.get(key);
    if (!current) {
      byUser.set(key, {
        ...row,
        sum: score,
        count: 1,
        best: score,
        updated_at: row.updated_at,
      });
    } else {
      current.sum += score;
      current.count += 1;
      if (score > current.best) current.best = score;
      current.updated_at = laterStamp(current.updated_at, row.updated_at);
    }
  }
  return [...byUser.values()].map((item) => ({
    ...item,
    score_id: item.user_id,
    value: mode === 'best' ? item.best : item.sum,
    total: item.sum,
    average: item.count ? item.sum / item.count : null,
    best: item.best,
    snippet: '',
    puzzle_number: null,
  }));
};

// All time = average × multiplier.
// Points keep the share of days played. Guesses use the week board's bands, so a thin history stops at 200%.
const weightedAllTime = (rows, possible, direction, valueOf) => {
  const span = Math.max(1, Number(possible) || 1);
  const byUser = new Map();
  for (const row of rows) {
    const day = isoDay(row.played_on);
    const missedTravle = row.slug === 'travle' && (row.solved === false || row.solved === 'f');
    if (missedTravle) {
      const key = Number(row.user_id);
      const current = byUser.get(key);
      if (!current) {
        const days = new Set();
        if (day) days.add(day);
        byUser.set(key, {
          row,
          sum: 0,
          count: 0,
          days,
          best: null,
          updated_at: row.updated_at,
        });
      } else if (day) {
        current.days.add(day);
      }
      continue;
    }
    const value = valueOf(row);
    if (value == null || Number.isNaN(Number(value))) continue;
    const numeric = Number(value);
    const key = Number(row.user_id);
    const current = byUser.get(key);
    const keepBest = direction !== 'lower'
      || isSolvedGuess(row)
      || (row.guesses == null && row.score != null && !Number.isNaN(Number(row.score)));
    if (!current) {
      const days = new Set();
      if (day) days.add(day);
      byUser.set(key, {
        row,
        sum: numeric,
        count: 1,
        days,
        best: keepBest ? numeric : null,
        updated_at: row.updated_at,
      });
    } else {
      current.sum += numeric;
      current.count += 1;
      if (day) current.days.add(day);
      if (direction === 'lower') {
        if (keepBest && (current.best == null || numeric < current.best)) current.best = numeric;
      } else if (numeric > current.best) {
        current.best = numeric;
      }
      if (laterStamp(current.updated_at, row.updated_at) === row.updated_at) {
        current.row = row;
        current.updated_at = row.updated_at;
      }
    }
  }
  return [...byUser.values()].filter((item) => item.count > 0).map((item) => {
    const average = item.sum / item.count;
    const filed = item.days.size || item.count;
    const ratio = Math.min(1, filed / span);
    const factor = direction === 'lower' ? consistencyMultiplier(ratio) : ratio;
    const percent = Math.round(factor * 1000) / 10;
    return {
      ...item.row,
      layout: 'summary',
      score_id: item.row.user_id,
      value: average * (percent / 100),
      average,
      multiplier: percent,
      best: item.best,
      played: filed,
      total: item.sum,
      solves: item.count,
      guesses: null,
      solved: direction === 'lower' ? item.best != null : true,
      snippet: '',
      puzzle_number: null,
      updated_at: item.updated_at,
    };
  });
};

const bestByUser = (rows, direction, valueOf) => {
  const byUser = new Map();
  for (const row of rows) {
    const value = valueOf(row);
    if (value == null || Number.isNaN(value)) continue;
    const candidate = { ...row, value };
    const key = Number(row.user_id);
    byUser.set(key, betterPlayer(byUser.get(key), candidate, direction));
  }
  return [...byUser.values()];
};

const withRanks = (players, direction, viewerId, basis) => {
  const ranks = assignRanks(
    players.map((player) => ({
      group_id: player.group_id,
      score_id: player.score_id,
      value: player.value,
      filed: player.layout === 'summary' || player.genres_filed == null
        ? null
        : Number(player.genres_filed),
    })),
    direction
  );
  return players
    .map((player) => ({
      user_id: Number(player.user_id),
      score_id: player.score_id == null ? null : Number(player.score_id),
      handle: player.handle,
      display_name: player.display_name,
      rank: ranks.get(`${Number(player.group_id)}:${Number(player.score_id)}`) ?? null,
      score: basis === 'score'
        ? ((player.solved === false || player.solved === 'f') && player.layout !== 'summary' ? null : player.value)
        : null,
      guesses: basis !== 'guesses' || player.layout === 'summary' || player.guesses == null
        ? null
        : Number(player.guesses),
      solved: player.layout === 'summary'
        ? (basis !== 'guesses' ? (direction === 'lower' ? player.best != null : true) : player.best != null)
        : player.solved !== false && player.solved !== 'f',
      layout: player.layout || 'score',
      played: player.played == null ? null : Number(player.played),
      solves: player.solves == null ? null : Number(player.solves),
      snippet: player.snippet || '',
      puzzle_number: player.puzzle_number == null ? null : Number(player.puzzle_number),
      portrait_url: player.portrait_url || null,
      played_on: isoDay(player.played_on) || null,
      updated_at: player.updated_at ? new Date(player.updated_at).toISOString() : null,
      total: player.total == null ? null : Number(player.total),
      average: player.average == null ? null : Number(player.average),
      best: player.best == null ? null : Number(player.best),
      multiplier: player.multiplier == null ? null : Number(player.multiplier),
      weighted: player.multiplier == null ? null : Number(player.value),
      attempt_percent: player.attempt_percent == null ? null : Number(player.attempt_percent),
      solve_percent: player.solve_percent == null ? null : Number(player.solve_percent),
      solved_percent: player.solved_percent == null ? null : Number(player.solved_percent),
      gave_up: player.gave_up == null ? null : Number(player.gave_up),
      possible: player.possible == null ? null : Number(player.possible),
      songless_total: player.songless_total === true,
      genres_filed: player.layout === 'summary' || player.genres_filed == null
        ? null
        : Number(player.genres_filed),
      mine: Number(player.user_id) === Number(viewerId),
    }))
    .sort((a, b) => a.rank - b.rank || a.user_id - b.user_id);
};

const buildStandings = (rows, viewerId, range) => {
  const todayCounts = new Map();
  const buckets = new Map();
  for (const row of rows) {
    const groupId = Number(row.group_id);
    if (isToday(row)) todayCounts.set(groupId, (todayCounts.get(groupId) || 0) + 1);
    const key = `${groupId}:${row.slug}`;
    const list = buckets.get(key) || [];
    list.push({
      ...row,
      group_id: groupId,
      user_id: Number(row.user_id),
      score_id: Number(row.score_id),
    });
    buckets.set(key, list);
  }

  const games = new Map();
  for (const [key, list] of buckets) {
    const sample = list[0];
    const direction = sample.sort_direction === 'lower' ? 'lower' : 'higher';
    const basis = sample.rank_basis;
    const today = list.filter(isToday);
    const week = list.filter(inWeek);
    const missedTravle = (row) => (
      row.slug === 'travle' && (row.solved === false || row.solved === 'f')
    );
    const scoreRows = (source) => source
      .filter((row) => (
        (row.score != null && !Number.isNaN(Number(row.score)))
        || missedTravle(row)
      ))
      .map((row) => ({
        ...row,
        value: missedTravle(row) ? GIVE_UP_RANK : Number(row.score),
      }));
    let registerDaily;
    let registerWeek;
    let registerAll;
    let summaryWeek;
    let summaryAll;
    let scoreWeek;
    let scoreAll;
    const pointValue = (row) => (row.score == null || Number.isNaN(Number(row.score)) ? null : Number(row.score));
    const filingValue = (row) => (
      (row.slug === 'redactle' || row.slug === 'semantle') && !isSolvedGuess(row) ? GIVE_UP_RANK : attemptGuesses(row)
    );
    if (basis === 'guesses') {
      registerDaily = bestByUser(today, 'lower', entryValue);
      summaryWeek = summaryForGuesses(week, possibleDays(list, 'week'));
      summaryAll = sample.slug === 'redactle' || sample.slug === 'semantle'
        ? redactleSummary(list, possibleDays(list, 'all'), true)
        : weightedAllTime(list, possibleDays(list, 'all'), 'lower', attemptGuesses);
      registerWeek = summaryWeek;
      registerAll = summaryAll;
      scoreWeek = week.map((row) => ({ ...row, value: filingValue(row) }));
      scoreAll = list.map((row) => ({ ...row, value: filingValue(row) }));
    } else {
      registerDaily = bestByUser(today, direction, entryValue);
      registerWeek = scoreRows(week);
      registerAll = scoreRows(list);
      summaryWeek = direction === 'lower'
        ? weightedAllTime(week, possibleDays(list, 'week'), direction, pointValue)
        : summarizeScores(week, 'sum');
      summaryAll = weightedAllTime(list, possibleDays(list, 'all'), direction, pointValue);
      scoreWeek = registerWeek;
      scoreAll = registerAll;
    }
    const rankDirection = basis === 'guesses' ? 'lower' : direction;
    const dailyEntries = withRanks(registerDaily, rankDirection, viewerId, basis);
    const weeklyEntries = withRanks(registerWeek, rankDirection, viewerId, basis);
    const allTimeEntries = withRanks(registerAll, rankDirection, viewerId, basis);
    const weekSummary = withRanks(summaryWeek, rankDirection, viewerId, basis);
    const allSummary = withRanks(summaryAll, rankDirection, viewerId, basis);
    const weeklyScoreEntries = withRanks(scoreWeek, rankDirection, viewerId, basis);
    const allTimeScoreEntries = withRanks(scoreAll, rankDirection, viewerId, basis);
    const mineWeek = weekSummary.find((entry) => entry.mine);
    const mineDaily = dailyEntries.find((entry) => entry.mine);
    const mineBest = allSummary.find((entry) => entry.mine);
    const end = range?.from ? (range.to || range.from) : null;
    const ranged = end
      ? list.filter((row) => {
        const on = isoDay(row.played_on);
        return on >= range.from && on <= end;
      })
      : [];
    let customPlayers = [];
    let customSummaryPlayers = [];
    if (end && basis === 'guesses' && singleCustomDay(range)) {
      customPlayers = bestByUser(ranged, 'lower', entryValue);
      customSummaryPlayers = customPlayers;
    } else if (end && basis === 'guesses') {
      customPlayers = summaryForGuesses(ranged, possibleDays(list, 'custom', range));
      customSummaryPlayers = customPlayers;
    } else if (end) {
      customPlayers = scoreRows(ranged);
      customSummaryPlayers = direction === 'lower'
        ? weightedAllTime(ranged, possibleDays(list, 'custom', range), direction, pointValue)
        : summarizeScores(ranged, 'sum');
    }
    const customEntries = end ? withRanks(customPlayers, rankDirection, viewerId, basis) : [];
    const customSummaryEntries = end ? withRanks(customSummaryPlayers, rankDirection, viewerId, basis) : [];
    const mineCustom = customSummaryEntries.find((entry) => entry.mine);
    games.set(key, {
      slug: sample.slug,
      rankBasis: basis,
      guessCap: sample.guess_cap === undefined
        ? undefined
        : (sample.guess_cap == null ? null : Number(sample.guess_cap)),
      dailyRank: mineDaily?.rank ?? null,
      dailyScore: basis === 'guesses'
        ? (mineDaily?.guesses ?? null)
        : (mineDaily?.score ?? null),
      dailySolved: mineDaily && (basis === 'guesses' || sample.slug === 'travle')
        ? mineDaily.solved !== false
        : null,
      weeklyRank: mineWeek?.rank ?? null,
      weeklyScore: basis === 'guesses' ? (mineWeek?.best ?? null) : (mineWeek?.score ?? null),
      weeklyAverage: mineWeek?.average ?? null,
      weeklyBest: mineWeek?.best ?? null,
      weeklyPlayed: mineWeek?.played ?? null,
      weeklySolves: mineWeek?.solves ?? null,
      weeklyPossible: mineWeek?.possible ?? null,
      weeklyGaveUp: mineWeek?.gave_up ?? null,
      allTimeRank: mineBest?.rank ?? null,
      allTimeScore: basis === 'guesses' ? (mineBest?.best ?? null) : (mineBest?.score ?? null),
      allTimeAverage: mineBest?.average ?? null,
      allTimePlayed: mineBest?.played ?? null,
      allTimeMultiplier: mineBest?.multiplier ?? null,
      allTimeWeighted: mineBest?.weighted ?? null,
      allTimeSolves: mineBest?.solves ?? null,
      allTimePossible: mineBest?.possible ?? null,
      allTimeGaveUp: mineBest?.gave_up ?? null,
      allTimeAttempt: mineBest?.attempt_percent ?? null,
      allTimeSolve: mineBest?.solve_percent ?? null,
      submissionsToday: today.length,
      submissionsWeek: week.length,
      submissionsAll: list.length,
      customRank: mineCustom?.rank ?? null,
      customScore: basis === 'guesses'
        ? (mineCustom?.layout === 'summary' ? (mineCustom?.best ?? null) : (mineCustom?.guesses ?? null))
        : (mineCustom?.score ?? null),
      customAverage: mineCustom?.average ?? null,
      customBest: mineCustom?.best ?? null,
      customPlayed: mineCustom?.played ?? null,
      customSolves: mineCustom?.solves ?? null,
      customPossible: mineCustom?.possible ?? null,
      customGaveUp: mineCustom?.gave_up ?? null,
      customSolved: basis === 'guesses' && mineCustom ? mineCustom.solved !== false : null,
      submissionsCustom: ranged.length,
      customEntries,
      dailyEntries,
      weeklyEntries,
      allTimeEntries,
      weeklyScoreEntries,
      allTimeScoreEntries,
      weekSummary,
      allSummary,
    });
  }

  const presentLeader = (entry) => {
    if (!entry) return null;
    return {
      user_id: entry.user_id,
      score_id: entry.score_id,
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
    };
  };

  const leadersOf = (entries, limit = 3) => entries.slice(0, limit).map(presentLeader);

  return {
    scoreCount(groupId) {
      return todayCounts.get(Number(groupId)) || 0;
    },
    standings(groupId) {
      const prefix = `${Number(groupId)}:`;
      const list = [];
      for (const [key, game] of games) {
        if (!key.startsWith(prefix)) continue;
        list.push({
          slug: game.slug,
          rank_basis: game.rankBasis,
          ...(game.guessCap !== undefined ? { guess_cap: game.guessCap } : {}),
          daily_rank: game.dailyRank,
          daily_score: game.dailyScore,
          daily_solved: game.dailySolved,
          weekly_rank: game.weeklyRank,
          weekly_score: game.weeklyScore,
          weekly_average: game.weeklyAverage,
          weekly_best: game.weeklyBest,
          weekly_played: game.weeklyPlayed,
          weekly_solves: game.weeklySolves,
          weekly_possible: game.weeklyPossible,
          weekly_gave_up: game.weeklyGaveUp,
          all_time_rank: game.allTimeRank,
          all_time_score: game.allTimeScore,
          all_time_average: game.allTimeAverage,
          all_time_played: game.allTimePlayed,
          all_time_multiplier: game.allTimeMultiplier,
          all_time_weighted: game.allTimeWeighted,
          all_time_solves: game.allTimeSolves,
          all_time_possible: game.allTimePossible,
          all_time_gave_up: game.allTimeGaveUp,
          all_time_attempt: game.allTimeAttempt,
          all_time_solve: game.allTimeSolve,
          submissions_today: game.submissionsToday,
          submissions_week: game.submissionsWeek,
          submissions_all: game.submissionsAll,
          players_today: game.dailyEntries.length,
          players_week: game.weekSummary.length,
          players_all: game.allSummary.length,
          leaders_today: leadersOf(game.dailyEntries),
          leaders_week: leadersOf(game.weekSummary),
          leaders_all: leadersOf(game.allSummary),
          mine_today: presentLeader(game.dailyEntries.find((entry) => entry.mine)),
          mine_week: presentLeader(game.weekSummary.find((entry) => entry.mine)),
          mine_all: presentLeader(game.allSummary.find((entry) => entry.mine)),
          custom_rank: game.customRank,
          custom_score: game.customScore,
          custom_average: game.customAverage,
          custom_best: game.customBest,
          custom_played: game.customPlayed,
          custom_solves: game.customSolves,
          custom_possible: game.customPossible,
          custom_gave_up: game.customGaveUp,
          custom_solved: game.customSolved,
          submissions_custom: game.submissionsCustom,
        });
      }
      return list;
    },
    board(groupId, game) {
      if (!game) return null;
      if (!game.enabled) {
        return {
          slug: game.slug,
          name: game.name,
          enabled: false,
          board: game.board,
          rank_basis: game.rank_basis,
          ...(game.guess_cap !== undefined ? { guess_cap: game.guess_cap == null ? null : Number(game.guess_cap) } : {}),
          daily_rank: null,
          weekly_rank: null,
          all_time_rank: null,
          entries: [],
          daily_entries: [],
          weekly_entries: [],
          all_time_entries: [],
        };
      }
      const found = games.get(`${Number(groupId)}:${game.slug}`);
      const dailyEntries = found ? found.dailyEntries : [];
      const weeklyEntries = found ? found.weeklyEntries : [];
      const allTimeEntries = found ? found.allTimeEntries : [];
      return {
        slug: game.slug,
        name: game.name,
        enabled: true,
        board: game.board,
        rank_basis: game.rank_basis,
        ...(game.guess_cap !== undefined ? { guess_cap: game.guess_cap == null ? null : Number(game.guess_cap) } : {}),
        min_entries: game.min_entries == null ? null : Number(game.min_entries),
        daily_rank: found ? found.dailyRank : null,
        weekly_rank: found ? found.weeklyRank : null,
        weekly_score: found ? found.weeklyScore : null,
        all_time_rank: found ? found.allTimeRank : null,
        all_time_score: found ? found.allTimeScore : null,
        all_time_average: found ? found.allTimeAverage : null,
        all_time_multiplier: found ? found.allTimeMultiplier : null,
        all_time_weighted: found ? found.allTimeWeighted : null,
        entries: dailyEntries,
        daily_entries: dailyEntries,
        weekly_entries: weeklyEntries,
        all_time_entries: allTimeEntries,
        weekly_scores: found ? found.weeklyScoreEntries : [],
        all_time_scores: found ? found.allTimeScoreEntries : [],
        weekly_leaderboard: found ? found.weekSummary : [],
        all_time_leaderboard: found ? found.allSummary : [],
        custom_entries: found ? found.customEntries : [],
        custom_rank: found ? found.customRank : null,
        custom_score: found ? found.customScore : null,
        submissions_today: found ? found.submissionsToday : 0,
        submissions_week: found ? found.submissionsWeek : 0,
        submissions_all: found ? found.submissionsAll : 0,
        submissions_custom: found ? found.submissionsCustom : 0,
      };
    },
  };
};

const entryValue = (row) => {
  if (row.rank_basis === 'guesses') {
    if ((row.slug === 'redactle' || row.slug === 'semantle') && !isSolvedGuess(row)) return GIVE_UP_RANK;
    if (row.guesses != null && !Number.isNaN(Number(row.guesses))) return Number(row.guesses);
    if (row.solved === false || row.solved === 'f') return missGuesses(row);
    return null;
  }
  if ((row.solved === false || row.solved === 'f') && (row.slug === 'travle' || row.score == null)) {
    return GIVE_UP_RANK;
  }
  if (row.score == null) return null;
  return Number(row.score);
};

const buildDayEntries = (rows, viewerId, slug) => {
  const list = rows.filter((row) => !slug || row.slug === slug);
  if (!list.length) return [];
  const sample = list[0];
  const basis = sample.rank_basis === 'guesses' ? 'guesses' : 'score';
  const direction = basis === 'guesses' || sample.sort_direction === 'lower' ? 'lower' : 'higher';
  const players = bestByUser(list, direction, entryValue);
  return withRanks(players, direction, viewerId, basis);
};

const buildGazette = (rows, viewerId) => {
  const today = rows.filter((row) => row.logged_today == null || isFlag(row.logged_today));
  const visible = today.filter(
    (row) => isFlag(row.enabled) || Number(row.user_id) === Number(viewerId)
  );
  const rankOf = new Map();
  const bySlug = new Map();
  for (const row of visible) {
    if (!isFlag(row.enabled)) continue;
    if (entryValue(row) == null) continue;
    const list = bySlug.get(row.slug) || [];
    list.push(row);
    bySlug.set(row.slug, list);
  }
  for (const [slug, list] of bySlug) {
    const direction = list[0].sort_direction === 'lower' ? 'lower' : 'higher';
    const ranks = assignRanks(
      list.map((row) => ({
        group_id: row.group_id,
        score_id: row.score_id,
        value: entryValue(row),
      })),
      direction
    );
    for (const [key, rank] of ranks) rankOf.set(`${slug}:${key}`, rank);
  }

  const cards = new Map();
  for (const row of visible) {
    const id = Number(row.score_id);
    let card = cards.get(id);
    if (!card) {
      card = {
        score_id: id,
        user_id: Number(row.user_id),
        handle: row.handle,
        display_name: row.display_name,
        slug: row.slug,
        name: row.game_name || row.name,
        rank_basis: row.rank_basis,
        ...(row.guess_cap !== undefined
          ? { guess_cap: row.guess_cap == null ? null : Number(row.guess_cap) }
          : {}),
        puzzle_number: row.puzzle_number == null ? null : Number(row.puzzle_number),
        score: row.score == null ? null : Number(row.score),
        guesses: row.guesses == null ? null : Number(row.guesses),
        solved: row.solved !== false && row.solved !== 'f',
        snippet: row.snippet || '',
        updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
        mine: Number(row.user_id) === Number(viewerId),
        groups: [],
      };
      cards.set(id, card);
    }
    const groupId = Number(row.group_id);
    if (card.groups.some((group) => group.group_id === groupId)) continue;
    const enabled = isFlag(row.enabled);
    card.groups.push({
      group_id: groupId,
      name: row.group_name,
      rank: enabled ? (rankOf.get(`${row.slug}:${groupId}:${row.score_id}`) ?? null) : null,
    });
  }

  return [...cards.values()]
    .map((card) => ({
      ...card,
      groups: [...card.groups].sort((a, b) => a.name.localeCompare(b.name) || a.group_id - b.group_id),
    }))
    .sort((a, b) => {
      const at = a.updated_at ? new Date(a.updated_at).getTime() : 0;
      const bt = b.updated_at ? new Date(b.updated_at).getTime() : 0;
      if (at !== bt) return bt - at;
      return b.score_id - a.score_id;
    });
};

const gazette = async (userId) => {
  requireDb();
  const listed = await query(scoreQueries.listGazette, [userId]);
  return { cards: buildGazette(listed.rows, userId) };
};

const loggedToday = async (userId) => {
  requireDb();
  const row = await one(null, scoreQueries.countLoggedToday, [userId]);
  return { count: Number(row?.count) || 0 };
};

const localIso = (timeZone) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
};

const todayScores = async (userId, timezone = 'UTC') => {
  requireDb();
  const listed = await query(scoreQueries.listLoggedTodayScores, [userId]);
  return {
    on: listed.rows[0]?.filed_on || localIso(timezone),
    scores: listed.rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      rank_basis: row.rank_basis,
      ...(row.guess_cap !== undefined
        ? { guess_cap: row.guess_cap == null ? null : Number(row.guess_cap) }
        : {}),
      score: row.score == null ? null : Number(row.score),
      guesses: row.guesses == null ? null : Number(row.guesses),
      solved: row.solved !== false && row.solved !== 'f',
      snippet: row.snippet || '',
    })),
  };
};

const numberOrNull = (value) => {
  if (value == null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const solvedFlag = (value) => value !== false && value !== 'f';

const songlessValues = (row) => {
  const genres = Array.isArray(row?.genres) ? row.genres : [];
  return genres.map((genre) => Number(genre?.score)).filter((value) => Number.isFinite(value));
};

const todayUsualValue = (row) => {
  if (row.rank_basis === 'guesses') {
    if (!solvedFlag(row.solved) || row.guesses == null || Number.isNaN(Number(row.guesses))) {
      const cap = row.guess_cap == null ? null : Number(row.guess_cap);
      return cap == null ? null : cap + 1;
    }
    return Number(row.guesses);
  }
  if (row.slug === 'songless') {
    const values = songlessValues(row);
    if (values.length) return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  return numberOrNull(row.score);
};

const usualOf = (row) => (
  row.rank_basis === 'guesses' ? numberOrNull(row.usual_guesses) : numberOrNull(row.usual_score)
);

const bestOf = (row) => (
  row.rank_basis === 'guesses' ? numberOrNull(row.best_guesses) : numberOrNull(row.best_score)
);

const lowerBetter = (row) => row.rank_basis === 'guesses' || row.sort_direction === 'lower';

const beatsUsual = (today, usual, lower) => (lower ? today < usual : today > usual);

const barOf = (today, usual) => {
  if (today == null || usual == null) return 0;
  const span = Math.abs(usual) || 1;
  return Math.min(1, Math.abs(today - usual) / span);
};

const presentUsualRow = (row) => {
  const usual = usualOf(row);
  const today = todayUsualValue(row);
  const prior = Number(row.prior_played) || 0;
  const solved = solvedFlag(row.solved);
  const first = prior < 1 || usual == null;
  const lower = lowerBetter(row);
  let outcome = 'first';
  let personalBest = false;
  let bar = 0;
  let delta = null;
  if (!first && (today != null || (!solved && (row.rank_basis === 'guesses' || row.slug === 'travle')))) {
    delta = today == null ? null : round1(Math.abs(today - usual));
    if (!solved && (row.rank_basis === 'guesses' || row.slug === 'travle')) {
      outcome = 'worse';
      bar = 1;
    } else if (today === usual) {
      outcome = 'even';
    } else if (beatsUsual(today, usual, lower)) {
      outcome = 'better';
      bar = barOf(today, usual);
    } else {
      outcome = 'worse';
      bar = barOf(today, usual);
    }
    const best = bestOf(row);
    personalBest = solved && best != null && today != null && beatsUsual(today, best, lower);
  }
  const displayScore = row.slug === 'songless' ? todayUsualValue(row) : numberOrNull(row.score);
  return {
    slug: row.slug,
    name: row.name,
    rank_basis: row.rank_basis,
    guess_cap: row.guess_cap == null ? null : Number(row.guess_cap),
    sort_direction: row.sort_direction === 'lower' ? 'lower' : 'higher',
    score: displayScore,
    guesses: row.guesses == null ? null : Number(row.guesses),
    solved,
    usual,
    today_value: today,
    best: bestOf(row),
    prior_played: prior,
    outcome,
    personal_best: personalBest,
    bar,
    delta,
  };
};

const round1 = (value) => Math.round(Number(value) * 10) / 10;

const usualToday = async (userId, timezone = 'UTC') => {
  requireDb();
  const listed = await query(scoreQueries.listUsualToday, [userId]);
  let games = listed.rows.map(presentUsualRow);
  try {
    const enabled = await require('./profileService').enabledSlugSet(userId);
    if (enabled) games = games.filter((game) => enabled.has(game.slug));
    const { slugOrder, sortWith } = require('./gameOrder');
    games = sortWith(games, await slugOrder(userId), (game) => game.slug);
  } catch (err) {
    console.error('Game filter failed:', err.message);
  }
  const rawToday = listed.rows[0]?.today;
  const on = rawToday instanceof Date && !Number.isNaN(rawToday.getTime())
    ? rawToday.toISOString().slice(0, 10)
    : (typeof rawToday === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawToday)
      ? rawToday.slice(0, 10)
      : localIso(timezone));
  return { on, games };
};

const standingsForGroups = async (viewerId, groupIds, range) => {
  if (!groupIds.length) return buildStandings([], viewerId, range);
  const listed = await query(scoreQueries.listWeekRows, [groupIds]);
  return buildStandings(listed.rows, viewerId, range);
};

const ARCHIVE_PAGE = 20;
const ARCHIVE_MAX = 40;

const archiveOptions = (input = {}) => {
  if (input.view === 'chart') return { view: 'chart' };
  const sort = ['newest', 'oldest', 'best', 'worst'].includes(input.sort) ? input.sort : 'newest';
  const game = typeof input.game === 'string' && /^[a-z0-9-]{1,40}$/.test(input.game) ? input.game : null;
  const limitRaw = Number.parseInt(input.limit, 10);
  const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, ARCHIVE_MAX) : ARCHIVE_PAGE;
  const offsetRaw = Number.parseInt(input.offset, 10);
  const offset = Number.isInteger(offsetRaw) && offsetRaw > 0 ? offsetRaw : 0;
  return { view: 'page', sort, game, limit, offset };
};

const presentArchiveRow = (row, sharedByScore, destinationsBySlug) => {
  const shared = sharedByScore.get(row.score_id) || [];
  const destinations = destinationsBySlug.get(row.slug) || [];
  const options = [...destinations];
  for (const group of shared) {
    if (!options.some((option) => option.group_id === group.group_id)) options.push(group);
  }
  const genres = parseGenres(row.genres).map((genre) => ({
    category: genre.category,
    score: genre.score == null ? null : Number(genre.score),
    snippet: genre.snippet || '',
    solved: genre.solved !== false,
  }));
  return {
    score_id: row.score_id,
    puzzle_number: row.puzzle_number,
    score: row.score == null ? null : Number(row.score),
    guesses: row.guesses == null ? null : Number(row.guesses),
    solved: row.solved === true || row.solved === 't',
    duration_seconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    hints: row.hints == null ? null : Number(row.hints),
    snippet: row.snippet || '',
    ...(genres.length ? { genres } : {}),
    played_on: isoDay(row.played_on) || null,
    logged_at: row.created_at ? new Date(row.created_at).toISOString() : null,
    game: {
      slug: row.slug,
      name: row.name,
      rank_basis: row.rank_basis,
      ...(row.guess_cap !== undefined
        ? { guess_cap: row.guess_cap == null ? null : Number(row.guess_cap) }
        : {}),
    },
    groups: shared,
    options,
  };
};

const archive = async (userId, input = {}) => {
  requireDb();
  const options = archiveOptions(input);
  if (options.view === 'chart') {
    const listed = await query(scoreQueries.listChart, [userId]);
    return {
      scores: listed.rows.map((row) => presentArchiveRow(row, new Map(), new Map())),
    };
  }
  const [listed, published, shareable] = await Promise.all([
    query(scoreQueries.listArchive, [userId, options.game, options.sort, options.limit + 1, options.offset]),
    query(scoreQueries.listArchivePublications, [userId]),
    query(scoreQueries.listShareableGroups, [userId]),
  ]);
  const page = listed.rows.slice(0, options.limit);
  const sharedByScore = new Map();
  for (const row of published.rows) {
    const list = sharedByScore.get(row.score_id) || [];
    list.push({ group_id: row.group_id, name: row.name });
    sharedByScore.set(row.score_id, list);
  }
  const destinationsBySlug = new Map();
  for (const row of shareable.rows) {
    const list = destinationsBySlug.get(row.slug) || [];
    list.push({ group_id: row.group_id, name: row.name });
    destinationsBySlug.set(row.slug, list);
  }
  return {
    scores: page.map((row) => presentArchiveRow(row, sharedByScore, destinationsBySlug)),
    has_more: listed.rows.length > options.limit,
  };
};

const removeScore = async (userId, scoreId) => {
  requireDb();
  const removed = await one(null, scoreQueries.deleteOwnedScore, [scoreId, userId]);
  if (!removed) httpError(404, 'Score not found');
  return { ok: true };
};

const updateShares = async (userId, scoreId, groupIds) => {
  requireDb();
  const score = await one(null, scoreQueries.findOwnedScore, [scoreId, userId]);
  if (!score) httpError(404, 'Score not found');
  const [destinations, published] = await Promise.all([
    query(scoreQueries.listDestinations, [userId, score.slug]),
    query(scoreQueries.listArchivePublications, [userId]),
  ]);
  const allowed = new Set(destinations.rows.map((row) => Number(row.group_id)));
  for (const row of published.rows) {
    if (Number(row.score_id) === Number(scoreId)) allowed.add(Number(row.group_id));
  }
  const wanted = [
    ...new Set(
      (Array.isArray(groupIds) ? groupIds : [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    ),
  ];
  if (wanted.some((id) => !allowed.has(id))) httpError(400, 'Unknown group');
  await withTransaction(async (client) => {
    await run(client, scoreQueries.deletePublications, [score.score_id]);
    for (const groupId of wanted) {
      await run(client, scoreQueries.insertPublication, [score.score_id, groupId]);
    }
  });
  return {
    score_id: score.score_id,
    groups: wanted.map((groupId) => {
      const named =
        destinations.rows.find((row) => Number(row.group_id) === groupId) ||
        published.rows.find((row) => Number(row.group_id) === groupId && Number(row.score_id) === Number(scoreId));
      return { group_id: groupId, name: named?.name || '' };
    }),
  };
};

const personalBests = async (userId) => {
  requireDb();
  const listed = await query(scoreQueries.listPersonalBests, [userId]);
  return {
    games: listed.rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      rank_basis: row.rank_basis,
      best_score: row.best_score == null ? null : Number(row.best_score),
      best_guesses: row.best_guesses == null ? null : Number(row.best_guesses),
      attained_at: row.attained_at ? new Date(row.attained_at).toISOString() : null,
    })),
  };
};

const numberLine = (value) => {
  if (value == null || Number.isNaN(Number(value))) return '';
  const num = Number(value);
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
};

const fermiLine = (value) => {
  if (value == null || Number.isNaN(Number(value))) return '';
  const num = Math.round(Number(value) * 100) / 100;
  if (Number.isInteger(num)) return String(num);
  const text = num.toFixed(2);
  return text.endsWith('0') ? num.toFixed(1) : text;
};

const todayLine = (row) => {
  if (row.rank_basis === 'guesses') {
    const cap = row.guess_cap;
    if (row.daily_solved === false) return cap ? `X/${cap}` : 'X';
    const mark = numberLine(row.daily_score);
    if (!mark) return '';
    return cap ? `${mark}/${cap}` : mark;
  }
  if (row.slug === 'travle') {
    if (row.daily_solved === false) return 'X';
    const mark = numberLine(row.daily_score);
    return mark !== '' ? `+${mark}` : '';
  }
  if (row.slug === 'fermi') return fermiLine(row.daily_score);
  if (row.slug === 'noillirk') {
    const mark = numberLine(row.daily_score);
    return mark ? `${mark}m` : '';
  }
  return numberLine(row.daily_score);
};

const weekLine = (row) => {
  if (row.rank_basis === 'guesses') {
    const best = row.weekly_best == null ? '—' : numberLine(row.weekly_best);
    const average = numberLine(row.weekly_average) || '—';
    const played = row.weekly_played == null ? '0' : String(row.weekly_played);
    return `${best} · ${average} · ${played}`;
  }
  if (row.slug === 'fermi') return fermiLine(row.weekly_score);
  return numberLine(row.weekly_score);
};

const HINT_GAMES = new Set(['redactle', 'semantle']);

const filterHintRows = (rows, hints = 'none') => {
  const mode = hints === 'used' ? 'used' : 'none';
  return rows.filter((row) => {
    if (!HINT_GAMES.has(row.slug)) return true;
    const count = row.hints == null || Number.isNaN(Number(row.hints)) ? 0 : Number(row.hints);
    if (mode === 'used') return count > 0;
    return count === 0;
  });
};

const expandSonglessRows = (rows) => (rows || []).flatMap((row) => {
  if (row.slug !== 'songless') return [row];
  const genres = parseGenres(row.genres);
  if (!genres.length) return [row];
  return genres.map((genre) => ({
    ...row,
    category: genre.category,
    score: genre.score == null ? row.score : Number(genre.score),
    snippet: genre.snippet || row.snippet,
    solved: genre.solved !== false && genre.solved !== 'f',
  }));
});

const collapseSongless = (rows) => (rows || []).map((row) => {
  if (row.slug !== 'songless') return row;
  const tally = songless.tallyRow(row);
  return {
    ...row,
    category: songless.podiumCategory,
    score: tally.points,
    genres_filed: tally.filed,
    songless_total: true,
    snippet: '',
  };
});

const rowsVisibleTo = async (rows, viewerId) => {
  const id = Number(viewerId);
  if (!Number.isInteger(id) || id <= 0 || !rows?.length) return rows;
  const hidden = await query(blockQueries.hiddenIds, [id]);
  if (!hidden.rows.length) return rows;
  const ids = new Set(hidden.rows.map((row) => Number(row.user_id)));
  return rows.filter((row) => !ids.has(Number(row.user_id)));
};

const rowsForBoard = (rows, hints = 'none', category = songless.podiumCategory) => {
  const hinted = filterHintRows(rows, hints);
  if (songless.ids.has(category)) {
    return filterCategoryRows(expandSonglessRows(hinted), category);
  }
  return collapseSongless(hinted);
};

const filterCategoryRows = (rows, category = songless.defaultCategory) => {
  const mode = songless.ids.has(category) ? category : songless.defaultCategory;
  return rows.filter((row) => {
    if (row.slug !== 'songless') return true;
    const value = row.category || songless.defaultCategory;
    return value === mode;
  });
};

const globalBoard = async (
  viewerId,
  timezone,
  userIds,
  range,
  hints = 'none',
  category = songless.podiumCategory
) => {
  requireDb();
  const ids = Array.isArray(userIds)
    ? userIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    : null;
  const listed = await query(scoreQueries.listGlobalRows, [safeZone(timezone), ids]);
  const visible = await rowsVisibleTo(listed.rows, viewerId);
  const filtered = rowsForBoard(visible, hints, category);
  return buildStandings(filtered, viewerId, range);
};

const glancePack = async (viewerId, timezone, userIds) => {
  requireDb();
  const ids = Array.isArray(userIds)
    ? userIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    : null;
  const listed = await query(scoreQueries.listGlobalRows, [safeZone(timezone), ids]);
  const visible = await rowsVisibleTo(listed.rows, viewerId);
  const pack = (category) => buildStandings(
    rowsForBoard(visible, 'none', category),
    viewerId,
    null
  );
  const main = pack(songless.podiumCategory);
  const songlessBoards = { all: main };
  for (const category of songless.categories) {
    songlessBoards[category.id] = pack(category.id);
  }
  return { main, songlessBoards };
};

const recap = async (userId, timezone, period) => {
  requireDb();
  const zone = safeZone(timezone);
  const span = period === 'week' ? 'week' : 'today';
  const listed = await query(scoreQueries.listGlobalRows, [zone, null]);
  const visible = await rowsVisibleTo(listed.rows, userId);
  const standings = buildStandings(
    rowsForBoard(visible, 'none', songless.podiumCategory),
    userId,
    null
  );
  const names = new Map();
  for (const row of listed.rows) names.set(row.slug, row.name);
  const games = [];
  for (const row of standings.standings(0)) {
    if (span === 'today') {
      if (row.daily_rank == null) continue;
      const line = todayLine(row);
      if (!line) continue;
      games.push({
        slug: row.slug,
        name: names.get(row.slug) || row.slug,
        rank: row.daily_rank,
        line,
      });
    } else if (row.weekly_rank != null || row.weekly_played != null) {
      const line = weekLine(row);
      if (!line) continue;
      games.push({
        slug: row.slug,
        name: names.get(row.slug) || row.slug,
        rank: row.weekly_rank,
        line,
      });
    }
  }
  const on = listed.rows.find((row) => row.today_on)?.today_on || isoInZone(new Date(), zone);
  let picked = games;
  try {
    const enabled = await require('./profileService').enabledSlugSet(userId);
    if (enabled) picked = games.filter((game) => enabled.has(game.slug));
    const { slugOrder, sortWith } = require('./gameOrder');
    picked = sortWith(picked, await slugOrder(userId), (game) => game.slug);
  } catch (err) {
    console.error('Game filter failed:', err.message);
  }
  return { period: span, on, games: picked };
};

module.exports = {
  preview,
  confirm,
  importPastes,
  assignRanks,
  buildStandings,
  buildDayEntries,
  buildGazette,
  gazette,
  loggedToday,
  todayScores,
  usualToday,
  wordleWeekValues,
  standingsForGroups,
  personalBests,
  archive,
  removeScore,
  updateShares,
  globalBoard,
  filterHintRows,
  filterCategoryRows,
  expandSonglessRows,
  rowsForBoard,
  glancePack,
  recap,
};
