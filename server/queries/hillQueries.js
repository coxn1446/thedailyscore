const hiddenAuthors = `
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks b
    WHERE (b.blocker_id = $2 AND b.blocked_id = s.user_id)
       OR (b.blocker_id = s.user_id AND b.blocked_id = $2)
  )`;

const listScores = `
  SELECT
    s.score_id,
    s.user_id,
    s.game_id,
    s.score,
    s.guesses,
    s.solved,
    s.hints,
    s.category,
    s.genres,
    to_char(s.played_on, 'YYYY-MM-DD') AS played_on,
    u.handle,
    u.display_name,
    u.portrait_url,
    ga.slug,
    ga.name AS game_name,
    ga.rank_basis,
    ga.sort_direction,
    ga.guess_cap
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE u.suspended = FALSE
    AND ga.active = TRUE
    AND ($1::int[] IS NULL OR s.user_id = ANY($1::int[]))
    ${hiddenAuthors}
`;

const findScope = `
  SELECT feed_scope
  FROM users
  WHERE user_id = $1
`;

module.exports = {
  listScores,
  findScope,
};
