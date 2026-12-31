const { USER_FIELDS } = require('./userQueries');

const listStats = `
  SELECT
    ga.slug,
    ga.name,
    ga.rank_basis,
    ga.guess_cap,
    ga.sort_order,
    COUNT(*)::int AS played,
    COUNT(*) FILTER (WHERE s.solved)::int AS solved_count,
    COUNT(*) FILTER (WHERE NOT s.solved)::int AS gave_up,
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
    )::numeric, 1) AS average_score,
    ROUND(AVG(s.guesses) FILTER (WHERE s.solved)::numeric, 1) AS average_guesses,
    ROUND(AVG(s.duration_seconds) FILTER (WHERE s.solved)::numeric, 0) AS average_duration_seconds,
    ROUND(AVG(s.hints) FILTER (WHERE s.solved)::numeric, 1) AS average_hints,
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
  JOIN games ga ON ga.game_id = s.game_id
  JOIN users u ON u.user_id = s.user_id
  WHERE s.user_id = $1
    AND (
      $2 = 'all'
      OR (
        $2 = 'today'
        AND s.played_on = (NOW() AT TIME ZONE u.timezone)::date
      )
      OR (
        $2 = 'week'
        AND s.played_on >= date_trunc('week', NOW() AT TIME ZONE u.timezone)::date
        AND s.played_on < date_trunc('week', NOW() AT TIME ZONE u.timezone)::date + 7
      )
      OR (
        $2 = 'month'
        AND s.played_on >= date_trunc('month', NOW() AT TIME ZONE u.timezone)::date
        AND s.played_on < (date_trunc('month', NOW() AT TIME ZONE u.timezone) + INTERVAL '1 month')::date
      )
    )
  GROUP BY ga.game_id, ga.slug, ga.name, ga.rank_basis, ga.guess_cap, ga.sort_order
  ORDER BY COALESCE(
    (SELECT ug.sort_order FROM user_games ug WHERE ug.user_id = $1 AND ug.game_id = ga.game_id),
    ga.sort_order
  ) ASC, ga.game_id ASC
`;

const listExport = `
  SELECT
    ga.name AS game,
    s.puzzle_number,
    s.score,
    s.guesses,
    s.solved,
    s.duration_seconds,
    s.hints,
    s.created_at
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.user_id = $1
  ORDER BY s.created_at ASC, s.score_id ASC
`;

const updateAlerts = `
  UPDATE users
  SET
    remind_daily = $2,
    alert_crown = $3,
    alert_new_member = $4,
    updated_at = NOW()
  WHERE user_id = $1
  RETURNING ${USER_FIELDS}
`;

const updateNotifications = `
  UPDATE users
  SET
    notifications = $2,
    updated_at = NOW()
  WHERE user_id = $1
  RETURNING ${USER_FIELDS}
`;

const updateNotificationPrefs = `
  UPDATE users
  SET
    notifications = COALESCE($2, notifications),
    remind_daily = COALESCE($3, remind_daily),
    alert_crown = COALESCE($4, alert_crown),
    alert_likes = COALESCE($5, alert_likes),
    alert_comments = COALESCE($6, alert_comments),
    alert_mentions = COALESCE($7, alert_mentions),
    alert_friends = COALESCE($8, alert_friends),
    alert_top_story = COALESCE($9, alert_top_story),
    updated_at = NOW()
  WHERE user_id = $1
  RETURNING ${USER_FIELDS}
`;

const updateNightMode = `
  UPDATE users
  SET
    night_mode = $2,
    updated_at = NOW()
  WHERE user_id = $1
  RETURNING ${USER_FIELDS}
`;

const updateFeedScope = `
  UPDATE users
  SET
    feed_scope = $2,
    updated_at = NOW()
  WHERE user_id = $1
  RETURNING ${USER_FIELDS}
`;

const updateProfile = `
  UPDATE users
  SET
    display_name = $2,
    handle = $3,
    email = $4,
    portrait_url = $5,
    updated_at = NOW()
  WHERE user_id = $1
  RETURNING ${USER_FIELDS}
`;

const deleteOwnPublications = `
  DELETE FROM score_publications
  WHERE score_id IN (SELECT score_id FROM scores WHERE user_id = $1)
`;

const deleteOwnScores = `
  DELETE FROM scores
  WHERE user_id = $1
`;

const promoteReplacementCurator = `
  UPDATE group_members m
  SET role = 'curator'
  WHERE m.user_id <> $1
    AND m.group_id IN (SELECT group_id FROM groups WHERE created_by = $1)
    AND NOT EXISTS (
      SELECT 1
      FROM group_members c
      WHERE c.group_id = m.group_id
        AND c.role = 'curator'
        AND c.user_id <> $1
    )
    AND m.user_id = (
      SELECT m2.user_id
      FROM group_members m2
      WHERE m2.group_id = m.group_id
        AND m2.user_id <> $1
      ORDER BY m2.created_at ASC, m2.user_id ASC
      LIMIT 1
    )
`;

const reassignCharteredGroups = `
  UPDATE groups g
  SET created_by = (
    SELECT m.user_id
    FROM group_members m
    WHERE m.group_id = g.group_id
      AND m.user_id <> $1
    ORDER BY m.created_at ASC, m.user_id ASC
    LIMIT 1
  )
  WHERE g.created_by = $1
    AND EXISTS (
      SELECT 1
      FROM group_members m
      WHERE m.group_id = g.group_id
        AND m.user_id <> $1
    )
`;

const deleteCharteredGroups = `
  DELETE FROM groups
  WHERE created_by = $1
`;

const deleteMemberships = `
  DELETE FROM group_members
  WHERE user_id = $1
`;

const deleteUser = `
  DELETE FROM users
  WHERE user_id = $1
  RETURNING user_id
`;

const listUserGames = `
  SELECT ga.slug, ug.enabled, ug.sort_order
  FROM user_games ug
  JOIN games ga ON ga.game_id = ug.game_id
  WHERE ug.user_id = $1
`;

const upsertUserGame = `
  INSERT INTO user_games (user_id, game_id, enabled, sort_order)
  VALUES ($1, $2, $3, $4)
  ON CONFLICT (user_id, game_id) DO UPDATE
  SET enabled = EXCLUDED.enabled,
      sort_order = EXCLUDED.sort_order
`;

module.exports = {
  listStats,
  listExport,
  updateProfile,
  updateAlerts,
  updateNotifications,
  updateNotificationPrefs,
  updateNightMode,
  updateFeedScope,
  deleteOwnPublications,
  deleteOwnScores,
  promoteReplacementCurator,
  reassignCharteredGroups,
  deleteCharteredGroups,
  deleteMemberships,
  deleteUser,
  listUserGames,
  upsertUserGame,
};
