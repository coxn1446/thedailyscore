const hiddenAuthors = `
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks b
    WHERE (b.blocker_id = $2 AND b.blocked_id = s.user_id)
       OR (b.blocker_id = s.user_id AND b.blocked_id = $2)
  )`;

const scoreFields = `
    s.score_id,
    s.user_id,
    s.game_id,
    s.puzzle_number,
    s.snippet,
    s.score,
    s.guesses,
    s.solved,
    s.hints,
    s.category,
    s.genres,
    s.played_on,
    s.created_at,
    u.handle,
    u.display_name,
    u.portrait_url,
    u.timezone,
    ga.slug,
    ga.name AS game_name,
    ga.rank_basis,
    ga.sort_direction,
    ga.guess_cap
`;

const listFiledToday = `
  SELECT ${scoreFields}
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE u.suspended = FALSE
    AND ga.active = TRUE
    AND (s.created_at AT TIME ZONE $1)::date = (NOW() AT TIME ZONE $1)::date
    AND ($3::int[] IS NULL OR s.user_id = ANY($3::int[]))
    ${hiddenAuthors}
  ORDER BY s.created_at DESC, s.score_id DESC
`;

const listScopeScores = `
  SELECT ${scoreFields}
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE u.suspended = FALSE
    AND ga.active = TRUE
    AND s.game_id = ANY($1::int[])
    AND ($3::int[] IS NULL OR s.user_id = ANY($3::int[]))
    ${hiddenAuthors}
`;

const listAuthorGameScores = `
  SELECT
    s.score_id,
    s.user_id,
    s.game_id,
    s.score,
    s.guesses,
    s.solved,
    s.category,
    s.genres,
    s.played_on,
    s.created_at,
    u.timezone,
    ga.slug,
    ga.rank_basis,
    ga.sort_direction
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.user_id = ANY($1::int[])
    AND s.game_id = ANY($2::int[])
`;

const listGameFiledDays = `
  SELECT
    s.user_id,
    s.game_id,
    to_char((s.created_at AT TIME ZONE u.timezone)::date, 'YYYY-MM-DD') AS filed_on
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  WHERE s.user_id = ANY($1::int[])
    AND s.game_id = ANY($2::int[])
  GROUP BY s.user_id, s.game_id, (s.created_at AT TIME ZONE u.timezone)::date
`;

const findScope = `
  SELECT feed_scope
  FROM users
  WHERE user_id = $1
`;

const listGamesAddedToday = `
  SELECT slug, name, created_at
  FROM games
  WHERE active = TRUE
    AND (created_at AT TIME ZONE $1)::date = (NOW() AT TIME ZONE $1)::date
  ORDER BY created_at DESC, slug ASC
`;

module.exports = {
  listFiledToday,
  listScopeScores,
  listAuthorGameScores,
  listGameFiledDays,
  findScope,
  listGamesAddedToday,
};
