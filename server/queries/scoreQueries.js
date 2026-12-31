const GAME_FIELDS = `
  game_id,
  slug,
  name,
  sort_direction,
  rank_basis,
  board,
  min_entries,
  guess_cap,
  resets_at,
  sort_order,
  active
`;

const findGameBySlug = `
  SELECT ${GAME_FIELDS}
  FROM games
  WHERE slug = $1
`;

const listDestinations = `
  SELECT g.group_id, g.name, g.timezone
  FROM group_members m
  JOIN groups g ON g.group_id = m.group_id
  JOIN group_games gg ON gg.group_id = g.group_id
  JOIN games ga ON ga.game_id = gg.game_id
  WHERE m.user_id = $1
    AND ga.slug = $2
    AND g.archived = FALSE
    AND gg.enabled = TRUE
  ORDER BY g.name ASC, g.group_id ASC
`;

const upsertScore = `
  INSERT INTO scores (
    user_id,
    game_id,
    puzzle_number,
    raw_paste,
    snippet,
    score,
    guesses,
    solved,
    played_on,
    duration_seconds,
    hints,
    category,
    genres,
    source
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10, $11, $12, $13::jsonb, $14)
  ON CONFLICT (user_id, game_id, puzzle_number, category) DO NOTHING
  RETURNING
    score_id,
    user_id,
    game_id,
    puzzle_number,
    raw_paste,
    snippet,
    score,
    guesses,
    solved,
    category,
    genres,
    source,
    created_at,
    updated_at
`;

const findSonglessScore = `
  SELECT
    score_id,
    user_id,
    game_id,
    puzzle_number,
    raw_paste,
    snippet,
    score,
    guesses,
    solved,
    category,
    genres,
    source,
    played_on
  FROM scores
  WHERE user_id = $1
    AND game_id = $2
    AND puzzle_number = $3
  ORDER BY created_at ASC, score_id ASC
  LIMIT 1
`;

const appendSonglessGenres = `
  UPDATE scores
  SET
    genres = $3::jsonb,
    snippet = $4,
    category = ''
  WHERE score_id = $1
    AND user_id = $2
  RETURNING
    score_id,
    user_id,
    game_id,
    puzzle_number,
    raw_paste,
    snippet,
    score,
    guesses,
    solved,
    category,
    genres,
    played_on,
    created_at,
    updated_at
`;

const listSonglessScores = `
  SELECT score_id, played_on, puzzle_number, genres, score, solved
  FROM scores
  WHERE user_id = $1
    AND game_id = $2
  ORDER BY created_at ASC, score_id ASC
`;

const listUserGameScores = `
  SELECT score_id, played_on, score, guesses, solved, puzzle_number, category
  FROM scores
  WHERE user_id = $1
    AND game_id = $2
    AND category = $3
`;

const deletePublications = `
  DELETE FROM score_publications
  WHERE score_id = $1
`;

const insertPublication = `
  INSERT INTO score_publications (score_id, group_id)
  VALUES ($1, $2)
  ON CONFLICT (score_id, group_id) DO NOTHING
`;

const setScoreImage = `
  UPDATE scores
  SET image_url = $3
  WHERE score_id = $1
    AND user_id = $2
  RETURNING image_url
`;

const setScoreCaption = `
  UPDATE scores
  SET caption = $3
  WHERE score_id = $1
    AND user_id = $2
  RETURNING caption
`;

// The score day starts at resets_at in the group timezone. Midnight when resets_at is 00:00.
const dayStart = (offsetExpr = '0') => `
  date_trunc('day', NOW() AT TIME ZONE g.timezone)
  + ga.resets_at
  - CASE
      WHEN (NOW() AT TIME ZONE g.timezone)::time < ga.resets_at THEN INTERVAL '1 day'
      ELSE INTERVAL '0'
    END
  - (${offsetExpr} * INTERVAL '1 day')
`;

const playedOn = `COALESCE(s.played_on, (s.created_at AT TIME ZONE g.timezone)::date)`;

const inDay = (offsetExpr = '0') => `
  ${playedOn} = (${dayStart(offsetExpr)})::date
`;

// Today's board: scores logged since resets_at in each group's timezone.
const listDailyBoard = `
  SELECT
    s.score_id,
    s.user_id,
    p.group_id,
    s.score AS value
  FROM score_publications p
  JOIN scores s ON s.score_id = p.score_id
  JOIN groups g ON g.group_id = p.group_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.game_id = $1
    AND p.group_id = ANY($2::int[])
    AND g.archived = FALSE
    AND s.score IS NOT NULL
    AND ${inDay('0')}
`;

// One puzzle's publications. A miss ranks as 7, after every solve.
const listPuzzleBoard = `
  SELECT
    s.score_id,
    s.user_id,
    p.group_id,
    CASE
      WHEN s.solved = FALSE AND s.guesses IS NOT NULL THEN 10000
      WHEN s.guesses IS NOT NULL THEN s.guesses
      ELSE 7
    END AS value
  FROM score_publications p
  JOIN scores s ON s.score_id = p.score_id
  WHERE s.game_id = $1
    AND s.puzzle_number = $2
    AND p.group_id = ANY($3::int[])
`;

// This week's publications. The week starts Monday 00:00 in the group timezone.
// logged_today uses resets_at in that timezone.
const listWeekRows = `
  SELECT
    p.group_id,
    ga.slug,
    ga.name,
    ga.sort_direction,
    ga.rank_basis,
    ga.guess_cap,
    ga.board,
    ga.min_entries,
    s.score_id,
    s.user_id,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.snippet,
    u.handle,
    u.display_name,
    u.portrait_url,
    s.played_on,
    s.updated_at,
    to_char((NOW() AT TIME ZONE g.timezone)::date, 'YYYY-MM-DD') AS today_on,
    to_char((g.created_at AT TIME ZONE g.timezone)::date, 'YYYY-MM-DD') AS group_on,
    to_char(COALESCE(gg.active_on, (gg.created_at AT TIME ZONE g.timezone)::date), 'YYYY-MM-DD') AS game_on,
    (
      ${inDay('0')}
    ) AS logged_today,
    (
      ${playedOn} >= date_trunc('week', NOW() AT TIME ZONE g.timezone)::date
      AND ${playedOn} < date_trunc('week', NOW() AT TIME ZONE g.timezone)::date + 7
    ) AS logged_this_week
  FROM score_publications p
  JOIN scores s ON s.score_id = p.score_id
  JOIN groups g ON g.group_id = p.group_id
  JOIN games ga ON ga.game_id = s.game_id
  JOIN users u ON u.user_id = s.user_id
  JOIN group_games gg
    ON gg.group_id = p.group_id
   AND gg.game_id = ga.game_id
   AND gg.enabled = TRUE
  WHERE p.group_id = ANY($1::int[])
    AND g.archived = FALSE
`;

// One local day of one game. Offset 0 is the current score day; 1 is the day before.
const listDayBoard = `
  SELECT
    p.group_id,
    ga.slug,
    ga.name,
    ga.sort_direction,
    ga.rank_basis,
    ga.guess_cap,
    ga.board,
    ga.min_entries,
    s.score_id,
    s.user_id,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.snippet,
    s.updated_at,
    u.handle,
    u.display_name
  FROM score_publications p
  JOIN scores s ON s.score_id = p.score_id
  JOIN groups g ON g.group_id = p.group_id
  JOIN games ga ON ga.game_id = s.game_id
  JOIN users u ON u.user_id = s.user_id
  JOIN group_games gg
    ON gg.group_id = p.group_id
   AND gg.game_id = ga.game_id
   AND gg.enabled = TRUE
  WHERE p.group_id = $1
    AND ga.slug = $2
    AND g.archived = FALSE
    AND ${inDay('$3::int')}
`;

const boardDate = `
  SELECT to_char((${dayStart('$3::int')})::date, 'YYYY-MM-DD') AS board_on
  FROM groups g
  JOIN games ga ON ga.slug = $2
  WHERE g.group_id = $1
`;

// Today's publications in the caller's groups. A disabled game stays visible only to its author.
const listGazette = `
  SELECT
    s.score_id,
    s.user_id,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.snippet,
    s.updated_at,
    ga.slug,
    ga.name AS game_name,
    ga.sort_direction,
    ga.rank_basis,
    ga.guess_cap,
    u.handle,
    u.display_name,
    g.group_id,
    g.name AS group_name,
    gg.enabled
  FROM group_members viewer
  JOIN groups g ON g.group_id = viewer.group_id
  JOIN score_publications p ON p.group_id = g.group_id
  JOIN scores s ON s.score_id = p.score_id
  JOIN games ga ON ga.game_id = s.game_id
  JOIN users u ON u.user_id = s.user_id
  JOIN group_games gg
    ON gg.group_id = g.group_id
   AND gg.game_id = ga.game_id
  WHERE viewer.user_id = $1
    AND g.archived = FALSE
    AND (gg.enabled = TRUE OR s.user_id = $1)
    AND ${inDay('0')}
  ORDER BY s.updated_at DESC, s.score_id DESC, g.name ASC
`;

// The caller's own results since midnight in their timezone.
const listLoggedTodayScores = `
  SELECT
    ga.slug,
    ga.name,
    ga.rank_basis,
    ga.guess_cap,
    ga.sort_order,
    s.score,
    s.guesses,
    s.solved,
    s.snippet,
    to_char(date_trunc('day', NOW() AT TIME ZONE u.timezone)::date, 'YYYY-MM-DD') AS filed_on
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  LEFT JOIN user_games ug ON ug.user_id = s.user_id AND ug.game_id = ga.game_id
  WHERE s.user_id = $1
    AND (s.updated_at AT TIME ZONE u.timezone) >= date_trunc('day', NOW() AT TIME ZONE u.timezone)
    AND (s.updated_at AT TIME ZONE u.timezone)
      < date_trunc('day', NOW() AT TIME ZONE u.timezone) + INTERVAL '1 day'
  ORDER BY COALESCE(ug.sort_order, ga.sort_order) ASC, ga.sort_order ASC, s.score_id ASC
`;

const countLoggedToday = `
  SELECT COUNT(*)::int AS count
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  WHERE s.user_id = $1
    AND (s.updated_at AT TIME ZONE u.timezone) >= date_trunc('day', NOW() AT TIME ZONE u.timezone)
    AND (s.updated_at AT TIME ZONE u.timezone)
      < date_trunc('day', NOW() AT TIME ZONE u.timezone) + INTERVAL '1 day'
`;

// Today's puzzle rows, with each game's prior all-time usual and best.
const listUsualToday = `
  WITH bounds AS (
    SELECT
      u.user_id,
      (NOW() AT TIME ZONE COALESCE(NULLIF(u.timezone, ''), 'UTC'))::date AS today
    FROM users u
    WHERE u.user_id = $1
  ),
  today_scores AS (
    SELECT DISTINCT ON (s.game_id)
      s.score_id,
      s.game_id,
      s.score,
      s.guesses,
      s.solved,
      s.genres,
      ga.slug,
      ga.name,
      ga.rank_basis,
      ga.guess_cap,
      ga.sort_direction,
      ga.sort_order,
      b.today
    FROM scores s
    JOIN bounds b ON b.user_id = s.user_id
    JOIN games ga ON ga.game_id = s.game_id
    WHERE s.user_id = $1
      AND s.played_on = b.today
      AND ga.active = TRUE
    ORDER BY s.game_id, s.score_id DESC
  ),
  prior AS (
    SELECT
      s.game_id,
      COUNT(*)::int AS prior_played,
      ROUND(AVG(
        CASE
          WHEN ga.slug = 'songless'
            AND jsonb_typeof(s.genres) = 'array'
            AND jsonb_array_length(s.genres) > 0
            THEN (
              SELECT AVG((g->>'score')::numeric)
              FROM jsonb_array_elements(s.genres) g
              WHERE g->>'score' IS NOT NULL
            )
          ELSE s.score
        END
      )::numeric, 1) AS usual_score,
      ROUND(AVG(s.guesses) FILTER (WHERE s.solved)::numeric, 1) AS usual_guesses,
      CASE
        WHEN ga.slug = 'songless' THEN MIN(
          COALESCE(
            (
              SELECT MIN((g->>'score')::numeric)
              FROM jsonb_array_elements(
                CASE WHEN jsonb_typeof(s.genres) = 'array' THEN s.genres ELSE '[]'::jsonb END
              ) g
            ),
            s.score
          )
        )
        WHEN ga.sort_direction = 'lower' AND ga.rank_basis = 'score' THEN MIN(s.score)
        ELSE MAX(s.score)
      END AS best_score,
      MIN(s.guesses) FILTER (WHERE s.solved AND s.guesses IS NOT NULL) AS best_guesses
    FROM scores s
    JOIN bounds b ON b.user_id = s.user_id
    JOIN games ga ON ga.game_id = s.game_id
    WHERE s.user_id = $1
      AND s.played_on < b.today
    GROUP BY s.game_id, ga.slug, ga.sort_direction, ga.rank_basis
  )
  SELECT
    t.slug,
    t.name,
    t.rank_basis,
    t.guess_cap,
    t.sort_direction,
    t.sort_order,
    t.score,
    t.guesses,
    t.solved,
    t.genres,
    t.today,
    COALESCE(p.prior_played, 0) AS prior_played,
    p.usual_score,
    p.usual_guesses,
    p.best_score,
    p.best_guesses
  FROM today_scores t
  LEFT JOIN prior p ON p.game_id = t.game_id
  ORDER BY t.sort_order ASC, t.game_id ASC
`;

const listPersonalBests = `
  SELECT
    ga.slug,
    ga.name,
    ga.rank_basis,
    ga.sort_order,
    best.score AS best_score,
    best.guesses AS best_guesses,
    best.attained_at
  FROM games ga
  LEFT JOIN LATERAL (
    SELECT picked.score, picked.guesses, picked.attained_at
    FROM (
      SELECT
        CASE
          WHEN ga.slug = 'songless'
            AND jsonb_typeof(s.genres) = 'array'
            AND jsonb_array_length(s.genres) > 0
            THEN (
              SELECT MIN((g->>'score')::numeric)
              FROM jsonb_array_elements(s.genres) g
            )
          ELSE s.score
        END AS score,
        s.guesses,
        s.updated_at AS attained_at
      FROM scores s
      WHERE s.game_id = ga.game_id
        AND s.user_id = $1
        AND (
          (ga.rank_basis = 'score' AND s.score IS NOT NULL)
          OR (ga.rank_basis = 'guesses' AND s.solved = TRUE AND s.guesses IS NOT NULL)
        )
    ) picked
    ORDER BY
      CASE WHEN ga.rank_basis = 'score' AND ga.sort_direction = 'lower' THEN picked.score END ASC NULLS LAST,
      CASE WHEN ga.rank_basis = 'score' AND ga.sort_direction <> 'lower' THEN picked.score END DESC NULLS LAST,
      CASE WHEN ga.rank_basis = 'guesses' THEN picked.guesses END ASC NULLS LAST,
      picked.attained_at ASC
    LIMIT 1
  ) best ON TRUE
  LEFT JOIN user_games ug ON ug.user_id = $1 AND ug.game_id = ga.game_id
  WHERE ga.active = TRUE
  ORDER BY COALESCE(ug.sort_order, ga.sort_order) ASC, ga.game_id ASC
`;

const listArchive = `
  SELECT
    s.score_id,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.duration_seconds,
    s.hints,
    s.snippet,
    s.genres,
    s.played_on,
    s.created_at,
    ga.slug,
    ga.name,
    ga.rank_basis,
    ga.guess_cap
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.user_id = $1
    AND ($2::text IS NULL OR ga.slug = $2)
    AND NOT EXISTS (
      SELECT 1
      FROM user_games ug
      WHERE ug.user_id = s.user_id
        AND ug.game_id = s.game_id
        AND ug.enabled = FALSE
    )
  ORDER BY
    CASE WHEN $3 = 'oldest' THEN s.created_at END ASC,
    CASE WHEN $3 = 'newest' THEN s.created_at END DESC,
    CASE
      WHEN $3 = 'best' AND ga.rank_basis = 'guesses' AND s.solved THEN s.guesses
    END ASC NULLS LAST,
    CASE
      WHEN $3 = 'best' AND ga.rank_basis <> 'guesses' AND ga.sort_direction = 'lower' THEN s.score
    END ASC NULLS LAST,
    CASE
      WHEN $3 = 'best' AND ga.rank_basis <> 'guesses' AND ga.sort_direction <> 'lower' THEN s.score
    END DESC NULLS LAST,
    CASE
      WHEN $3 = 'worst' AND ga.rank_basis = 'guesses' AND s.solved THEN s.guesses
    END DESC NULLS LAST,
    CASE
      WHEN $3 = 'worst' AND ga.rank_basis <> 'guesses' AND ga.sort_direction = 'lower' THEN s.score
    END DESC NULLS LAST,
    CASE
      WHEN $3 = 'worst' AND ga.rank_basis <> 'guesses' AND ga.sort_direction <> 'lower' THEN s.score
    END ASC NULLS LAST,
    s.score_id DESC
  LIMIT $4 OFFSET $5
`;

const listChart = `
  SELECT
    s.score_id,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.played_on,
    s.created_at,
    ga.slug,
    ga.name,
    ga.rank_basis,
    ga.guess_cap
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.user_id = $1
    AND NOT EXISTS (
      SELECT 1
      FROM user_games ug
      WHERE ug.user_id = s.user_id
        AND ug.game_id = s.game_id
        AND ug.enabled = FALSE
    )
  ORDER BY s.played_on ASC, s.score_id ASC
`;

const listArchivePublications = `
  SELECT p.score_id, g.group_id, g.name
  FROM score_publications p
  JOIN scores s ON s.score_id = p.score_id
  JOIN groups g ON g.group_id = p.group_id
  WHERE s.user_id = $1
  ORDER BY g.name ASC, g.group_id ASC
`;

const listShareableGroups = `
  SELECT ga.slug, g.group_id, g.name
  FROM group_members m
  JOIN groups g ON g.group_id = m.group_id
  JOIN group_games gg ON gg.group_id = g.group_id AND gg.enabled = TRUE
  JOIN games ga ON ga.game_id = gg.game_id
  WHERE m.user_id = $1
    AND g.archived = FALSE
  ORDER BY g.name ASC, g.group_id ASC
`;

const findOwnedScore = `
  SELECT s.score_id, ga.slug
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.score_id = $1
    AND s.user_id = $2
`;

const deleteOwnedScore = `
  DELETE FROM scores
  WHERE score_id = $1
    AND user_id = $2
  RETURNING score_id
`;

// Global board. $1 is the viewer's IANA timezone. $2 is an optional user filter.
// Null includes every player. game_on is the game's first puzzle date.
const listGlobalRows = `
  SELECT
    0 AS group_id,
    ga.slug,
    ga.name,
    ga.sort_direction,
    ga.rank_basis,
    ga.guess_cap,
    ga.board,
    ga.min_entries,
    s.score_id,
    s.user_id,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.snippet,
    s.hints,
    s.category,
    s.genres,
    u.handle,
    u.display_name,
    u.portrait_url,
    s.played_on,
    s.updated_at,
    to_char((NOW() AT TIME ZONE $1)::date, 'YYYY-MM-DD') AS today_on,
    CASE ga.slug
      WHEN 'krillion' THEN '2026-07-16'
      WHEN 'map-tap' THEN '2024-06-21'
      WHEN 'wordle' THEN '2021-06-19'
      WHEN 'size-it-up' THEN '2026-08-10'
      WHEN 'redactle' THEN '2022-04-07'
      WHEN 'time-guesser' THEN '2023-06-01'
      WHEN 'semantle' THEN '2022-01-29'
      WHEN 'farflung' THEN '2026-10-05'
      WHEN 'eraly' THEN '2026-10-16'
      WHEN 'fermi' THEN '2026-07-27'
      WHEN 'hivemind' THEN '2026-10-27'
      WHEN 'noillirk' THEN '2026-09-27'
      WHEN 'medrare' THEN '2026-10-28'
      WHEN 'krillion-nyc' THEN '2026-12-02'
      WHEN 'songless' THEN '2025-08-29'
      WHEN 'deep-sleeper' THEN '2026-11-15'
      WHEN 'glyph' THEN '2026-01-01'
      WHEN 'travle' THEN '2022-12-15'
      WHEN 'factoroid' THEN '2026-12-16'
      WHEN 'globle' THEN '2022-01-26'
      WHEN 'flagle' THEN '2022-02-22'
      WHEN 'paint-swirl' THEN '2026-11-27'
      WHEN 'cinenerdle' THEN '2022-11-03'
      ELSE to_char((NOW() AT TIME ZONE $1)::date, 'YYYY-MM-DD')
    END AS game_on,
    CASE ga.slug
      WHEN 'krillion' THEN '2026-07-16'
      WHEN 'map-tap' THEN '2024-06-21'
      WHEN 'wordle' THEN '2021-06-19'
      WHEN 'size-it-up' THEN '2026-08-10'
      WHEN 'redactle' THEN '2022-04-07'
      WHEN 'time-guesser' THEN '2023-06-01'
      WHEN 'semantle' THEN '2022-01-29'
      WHEN 'farflung' THEN '2026-10-05'
      WHEN 'eraly' THEN '2026-10-16'
      WHEN 'fermi' THEN '2026-07-27'
      WHEN 'hivemind' THEN '2026-10-27'
      WHEN 'noillirk' THEN '2026-09-27'
      WHEN 'medrare' THEN '2026-10-28'
      WHEN 'krillion-nyc' THEN '2026-12-02'
      WHEN 'songless' THEN '2025-08-29'
      WHEN 'deep-sleeper' THEN '2026-11-15'
      WHEN 'glyph' THEN '2026-01-01'
      WHEN 'travle' THEN '2022-12-15'
      WHEN 'factoroid' THEN '2026-12-16'
      WHEN 'globle' THEN '2022-01-26'
      WHEN 'flagle' THEN '2022-02-22'
      WHEN 'paint-swirl' THEN '2026-11-27'
      WHEN 'cinenerdle' THEN '2022-11-03'
      ELSE to_char((NOW() AT TIME ZONE $1)::date, 'YYYY-MM-DD')
    END AS group_on,
    (s.played_on = (NOW() AT TIME ZONE $1)::date) AS logged_today,
    (
      s.played_on >= date_trunc('week', NOW() AT TIME ZONE $1)::date
      AND s.played_on < date_trunc('week', NOW() AT TIME ZONE $1)::date + 7
    ) AS logged_this_week
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  JOIN users u ON u.user_id = s.user_id
  WHERE u.suspended = FALSE
    AND ($2::int[] IS NULL OR s.user_id = ANY($2::int[]))
`;

module.exports = {
  findGameBySlug,
  listDestinations,
  upsertScore,
  findSonglessScore,
  appendSonglessGenres,
  listSonglessScores,
  listUserGameScores,
  deletePublications,
  insertPublication,
  setScoreImage,
  setScoreCaption,
  listDailyBoard,
  listPuzzleBoard,
  listWeekRows,
  listDayBoard,
  boardDate,
  listGazette,
  listLoggedTodayScores,
  countLoggedToday,
  listUsualToday,
  listPersonalBests,
  listArchive,
  listChart,
  listArchivePublications,
  listShareableGroups,
  findOwnedScore,
  deleteOwnedScore,
  listGlobalRows,
};
