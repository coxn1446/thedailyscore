const SELECT_FIELDS = `
  ut.trophy_id,
  ut.awarded_at,
  ut.source_score_id,
  ut.award_count,
  ut.game_id,
  ut.played_on,
  ga.slug AS game_slug,
  ga.name AS game_name
`;

const listForUser = `
  WITH podium AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      COUNT(*)::int AS award_count,
      MAX(ut.awarded_at) AS awarded_at,
      (ARRAY_AGG(ut.source_score_id ORDER BY ut.awarded_at DESC))[1] AS source_score_id,
      MAX(ut.played_on) AS played_on
    FROM user_trophies ut
    WHERE ut.user_id = $1
      AND ut.trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze')
    GROUP BY ut.user_id, ut.trophy_id, ut.game_id
  ),
  polyglot AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      COUNT(*)::int AS award_count,
      MAX(ut.awarded_at) AS awarded_at,
      (ARRAY_AGG(ut.source_score_id ORDER BY ut.awarded_at DESC))[1] AS source_score_id,
      MAX(ut.played_on) AS played_on
    FROM user_trophies ut
    WHERE ut.user_id = $1
      AND ut.trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold')
    GROUP BY ut.user_id, ut.trophy_id, ut.game_id
  ),
  weeks AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      COUNT(*)::int AS award_count,
      MAX(ut.awarded_at) AS awarded_at,
      (ARRAY_AGG(ut.source_score_id ORDER BY ut.awarded_at DESC))[1] AS source_score_id,
      MAX(ut.played_on) AS played_on
    FROM user_trophies ut
    WHERE ut.user_id = $1
      AND ut.trophy_id = 'week_streak_7'
    GROUP BY ut.user_id, ut.trophy_id, ut.game_id
  ),
  other AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      ut.award_count,
      ut.awarded_at,
      ut.source_score_id,
      ut.played_on
    FROM user_trophies ut
    WHERE ut.user_id = $1
      AND ut.trophy_id NOT IN (
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'day_games_bronze',
        'day_games_silver',
        'day_games_gold',
        'week_streak_7'
      )
  ),
  combined AS (
    SELECT * FROM podium
    UNION ALL
    SELECT * FROM polyglot
    UNION ALL
    SELECT * FROM weeks
    UNION ALL
    SELECT * FROM other
  )
  SELECT ${SELECT_FIELDS}
  FROM combined ut
  LEFT JOIN games ga ON ga.game_id = ut.game_id
  ORDER BY ut.awarded_at DESC, ut.trophy_id ASC, ut.game_id ASC NULLS FIRST
`;

const listForUsers = `
  WITH podium AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      COUNT(*)::int AS award_count,
      MAX(ut.awarded_at) AS awarded_at,
      (ARRAY_AGG(ut.source_score_id ORDER BY ut.awarded_at DESC))[1] AS source_score_id,
      MAX(ut.played_on) AS played_on
    FROM user_trophies ut
    WHERE ut.user_id = ANY($1::int[])
      AND ut.trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze')
    GROUP BY ut.user_id, ut.trophy_id, ut.game_id
  ),
  polyglot AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      COUNT(*)::int AS award_count,
      MAX(ut.awarded_at) AS awarded_at,
      (ARRAY_AGG(ut.source_score_id ORDER BY ut.awarded_at DESC))[1] AS source_score_id,
      MAX(ut.played_on) AS played_on
    FROM user_trophies ut
    WHERE ut.user_id = ANY($1::int[])
      AND ut.trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold')
    GROUP BY ut.user_id, ut.trophy_id, ut.game_id
  ),
  weeks AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      COUNT(*)::int AS award_count,
      MAX(ut.awarded_at) AS awarded_at,
      (ARRAY_AGG(ut.source_score_id ORDER BY ut.awarded_at DESC))[1] AS source_score_id,
      MAX(ut.played_on) AS played_on
    FROM user_trophies ut
    WHERE ut.user_id = ANY($1::int[])
      AND ut.trophy_id = 'week_streak_7'
    GROUP BY ut.user_id, ut.trophy_id, ut.game_id
  ),
  other AS (
    SELECT
      ut.user_id,
      ut.trophy_id,
      ut.game_id,
      ut.award_count,
      ut.awarded_at,
      ut.source_score_id,
      ut.played_on
    FROM user_trophies ut
    WHERE ut.user_id = ANY($1::int[])
      AND ut.trophy_id NOT IN (
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'day_games_bronze',
        'day_games_silver',
        'day_games_gold',
        'week_streak_7'
      )
  ),
  combined AS (
    SELECT * FROM podium
    UNION ALL
    SELECT * FROM polyglot
    UNION ALL
    SELECT * FROM weeks
    UNION ALL
    SELECT * FROM other
  )
  SELECT ut.user_id, ${SELECT_FIELDS}
  FROM combined ut
  LEFT JOIN games ga ON ga.game_id = ut.game_id
  ORDER BY ut.awarded_at DESC, ut.trophy_id ASC, ut.game_id ASC NULLS FIRST
`;

const listForScore = `
  SELECT ${SELECT_FIELDS}
  FROM user_trophies ut
  LEFT JOIN games ga ON ga.game_id = ut.game_id
  WHERE ut.source_score_id = $1
  ORDER BY ut.awarded_at DESC, ut.trophy_id ASC
`;

const listForScores = `
  SELECT ut.source_score_id, ${SELECT_FIELDS}
  FROM user_trophies ut
  LEFT JOIN games ga ON ga.game_id = ut.game_id
  WHERE ut.source_score_id = ANY($1::int[])
  ORDER BY ut.awarded_at DESC, ut.trophy_id ASC
`;

const insertOneShot = `
  INSERT INTO user_trophies (user_id, trophy_id, source_score_id, award_count, game_id)
  VALUES ($1, $2, $3, 1, $4)
  ON CONFLICT (user_id, trophy_id, (COALESCE(game_id, 0)))
    WHERE trophy_id NOT IN (
      'podium_gold',
      'podium_silver',
      'podium_bronze',
      'day_games_bronze',
      'day_games_silver',
      'day_games_gold',
      'week_streak_7'
    )
  DO NOTHING
  RETURNING trophy_id, awarded_at, source_score_id, award_count, game_id, played_on
`;

const upsertRepeatable = `
  INSERT INTO user_trophies (user_id, trophy_id, source_score_id, awarded_at, award_count, game_id)
  VALUES ($1, $2, $3, NOW(), 1, $4)
  ON CONFLICT (user_id, trophy_id, (COALESCE(game_id, 0)))
    WHERE trophy_id NOT IN (
      'podium_gold',
      'podium_silver',
      'podium_bronze',
      'day_games_bronze',
      'day_games_silver',
      'day_games_gold',
      'week_streak_7'
    )
  DO UPDATE
  SET source_score_id = EXCLUDED.source_score_id,
      awarded_at = EXCLUDED.awarded_at,
      award_count = user_trophies.award_count + 1
  RETURNING trophy_id, awarded_at, source_score_id, award_count, game_id, played_on
`;

const insertHistorical = `
  INSERT INTO user_trophies (user_id, trophy_id, source_score_id, awarded_at, award_count, game_id)
  VALUES ($1, $2, $3, $4, 1, $5)
  ON CONFLICT (user_id, trophy_id, (COALESCE(game_id, 0)))
    WHERE trophy_id NOT IN (
      'podium_gold',
      'podium_silver',
      'podium_bronze',
      'day_games_bronze',
      'day_games_silver',
      'day_games_gold',
      'week_streak_7'
    )
  DO NOTHING
  RETURNING trophy_id, awarded_at, source_score_id, award_count, game_id, played_on
`;

const upsertHistorical = `
  INSERT INTO user_trophies (user_id, trophy_id, source_score_id, awarded_at, award_count, game_id)
  VALUES ($1, $2, $3, $4, 1, $5)
  ON CONFLICT (user_id, trophy_id, (COALESCE(game_id, 0)))
    WHERE trophy_id NOT IN (
      'podium_gold',
      'podium_silver',
      'podium_bronze',
      'day_games_bronze',
      'day_games_silver',
      'day_games_gold',
      'week_streak_7'
    )
  DO UPDATE
  SET source_score_id = EXCLUDED.source_score_id,
      awarded_at = EXCLUDED.awarded_at,
      award_count = user_trophies.award_count + 1
  RETURNING trophy_id, awarded_at, source_score_id, award_count, game_id, played_on
`;

const listDayPeers = `
  SELECT
    s.score_id,
    s.user_id,
    CASE
      WHEN ga.slug = 'songless' AND $3 <> 'all' THEN (genre.item->>'score')::numeric
      ELSE s.score
    END AS score,
    s.guesses,
    s.solved,
    s.hints,
    s.genres,
    s.played_on::text AS played_on,
    CASE
      WHEN ga.slug = 'songless' AND $3 <> 'all' THEN genre.item->>'category'
      WHEN ga.slug = 'songless' THEN 'all'
      ELSE s.category
    END AS category,
    ga.slug,
    ga.rank_basis,
    ga.sort_direction,
    ga.guess_cap
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  JOIN users u ON u.user_id = s.user_id
  LEFT JOIN LATERAL (
    SELECT item
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(s.genres) = 'array' THEN s.genres ELSE '[]'::jsonb END
    ) item
    WHERE ga.slug = 'songless'
      AND $3 <> 'all'
      AND item->>'category' = $3
  ) genre ON TRUE
  WHERE s.game_id = $1
    AND s.played_on = $2::date
    AND u.suspended = FALSE
    AND (
      (ga.slug <> 'songless' AND s.category = $3)
      OR (ga.slug = 'songless' AND $3 = 'all')
      OR (ga.slug = 'songless' AND $3 <> 'all' AND genre.item IS NOT NULL)
    )
    AND (
      $4::text IS NULL
      OR ($4 = 'used' AND COALESCE(s.hints, 0) > 0)
      OR ($4 = 'none' AND COALESCE(s.hints, 0) = 0)
    )
`;

const deletePodiumForDay = `
  DELETE FROM user_trophies ut
  WHERE ut.game_id = $1
    AND ut.played_on = $2::date
    AND ut.trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze')
    AND (
      ut.source_score_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM scores s
        JOIN games ga ON ga.game_id = s.game_id
        WHERE s.score_id = ut.source_score_id
          AND (
            (ga.slug <> 'songless' AND s.category = $3)
            OR (
              ga.slug = 'songless'
              AND (
                $3 = 'all'
                OR EXISTS (
                  SELECT 1
                  FROM jsonb_array_elements(
                    CASE WHEN jsonb_typeof(s.genres) = 'array' THEN s.genres ELSE '[]'::jsonb END
                  ) g
                  WHERE g->>'category' = $3
                )
              )
            )
          )
          AND (
            $4::text IS NULL
            OR ($4 = 'used' AND COALESCE(s.hints, 0) > 0)
            OR ($4 = 'none' AND COALESCE(s.hints, 0) = 0)
          )
      )
    )
`;

const insertPodiumDay = `
  INSERT INTO user_trophies (
    user_id, trophy_id, source_score_id, awarded_at, award_count, game_id, played_on
  )
  VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), 1, $5, $6::date)
  RETURNING trophy_id, awarded_at, source_score_id, award_count, game_id, played_on
`;

const countScores = `
  SELECT COUNT(*)::int AS count
  FROM scores
  WHERE user_id = $1
`;

const countScoresForGame = `
  SELECT COUNT(*)::int AS count
  FROM scores
  WHERE user_id = $1
    AND game_id = $2
`;

const countScoresOnLocalDay = `
  SELECT COUNT(*)::int AS count
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  WHERE s.user_id = $1
    AND (s.created_at AT TIME ZONE u.timezone)::date = $2::date
`;

const listFiledDays = `
  SELECT DISTINCT (s.created_at AT TIME ZONE u.timezone)::date::text AS filed_on
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  WHERE s.user_id = $1
`;

const insertWeekStreak = `
  INSERT INTO user_trophies (
    user_id, trophy_id, source_score_id, awarded_at, award_count, game_id, played_on
  )
  VALUES ($1, 'week_streak_7', $2, COALESCE($3::timestamptz, NOW()), 1, NULL, $4::date)
  ON CONFLICT (user_id, trophy_id, played_on)
    WHERE trophy_id = 'week_streak_7'
  DO NOTHING
  RETURNING trophy_id, awarded_at, source_score_id, award_count, game_id, played_on
`;

const deleteWeekStreak = `
  DELETE FROM user_trophies
  WHERE trophy_id = 'week_streak_7'
`;

const insertDayGame = `
  INSERT INTO user_trophies (
    user_id, trophy_id, source_score_id, awarded_at, award_count, game_id, played_on
  )
  VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), 1, NULL, $5::date)
  ON CONFLICT (user_id, trophy_id, played_on)
    WHERE trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold')
  DO NOTHING
  RETURNING trophy_id, awarded_at, source_score_id, award_count, game_id, played_on
`;

const deleteDayGames = `
  DELETE FROM user_trophies
  WHERE trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold', 'polyglot_5')
`;

const deleteSweep = `
  DELETE FROM user_trophies
  WHERE trophy_id = 'daily_sweep'
`;

const deleteVolume = `
  DELETE FROM user_trophies
  WHERE trophy_id IN (
    'filed_1', 'filed_10', 'filed_100', 'filed_250', 'filed_1000',
    'game_filed_1', 'game_filed_10', 'game_filed_100', 'game_filed_250', 'game_filed_1000'
  )
`;

const listPlayedDays = `
  SELECT DISTINCT played_on::text AS played_on
  FROM scores
  WHERE user_id = $1
  ORDER BY played_on DESC
`;

const listSlugsOnDay = `
  SELECT DISTINCT ga.slug
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.user_id = $1
    AND s.played_on = $2::date
`;

const listEnabledSlugs = `
  SELECT ga.slug, COALESCE(ug.enabled, TRUE) AS enabled
  FROM games ga
  LEFT JOIN user_games ug ON ug.user_id = $1 AND ug.game_id = ga.game_id
  WHERE ga.active = TRUE
  ORDER BY COALESCE(ug.sort_order, ga.sort_order), ga.slug
`;

const clearAll = `
  DELETE FROM user_trophies
`;

const listBackfillScores = `
  SELECT
    s.score_id,
    s.user_id,
    s.game_id,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.category,
    s.genres,
    s.hints,
    s.played_on::text AS played_on,
    s.created_at,
    u.timezone,
    ga.slug,
    ga.name AS game_name,
    ga.rank_basis,
    ga.sort_direction,
    ga.guess_cap
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  JOIN users u ON u.user_id = s.user_id
  WHERE u.suspended = FALSE
  ORDER BY s.user_id ASC, s.created_at ASC, s.score_id ASC
`;

const findGameMeta = `
  SELECT game_id, slug, name
  FROM games
  WHERE game_id = $1
`;

module.exports = {
  listForUser,
  listForUsers,
  listForScore,
  listForScores,
  insertOneShot,
  upsertRepeatable,
  insertHistorical,
  upsertHistorical,
  listDayPeers,
  deletePodiumForDay,
  insertPodiumDay,
  countScores,
  countScoresForGame,
  countScoresOnLocalDay,
  listFiledDays,
  insertWeekStreak,
  deleteWeekStreak,
  insertDayGame,
  deleteDayGames,
  deleteSweep,
  deleteVolume,
  listPlayedDays,
  listSlugsOnDay,
  listEnabledSlugs,
  clearAll,
  listBackfillScores,
  findGameMeta,
};
