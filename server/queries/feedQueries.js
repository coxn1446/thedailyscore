const hiddenAuthors = `
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks b
    WHERE (b.blocker_id = $1 AND b.blocked_id = s.user_id)
       OR (b.blocker_id = s.user_id AND b.blocked_id = $1)
  )`;

const viewerPlayed = `
  EXISTS (
    SELECT 1
    FROM scores mine
    WHERE mine.user_id = $1
      AND mine.game_id = s.game_id
      AND mine.puzzle_number = s.puzzle_number
      AND mine.score_id <> s.score_id
  ) AS viewer_played`;

const listFeed = `
  SELECT
    s.score_id,
    s.user_id,
    s.game_id,
    s.puzzle_number,
    s.snippet,
    s.score,
    s.guesses,
    s.solved,
    s.category,
    s.genres,
    s.played_on,
    s.image_url,
    s.caption,
    s.source,
    s.created_at,
    u.handle,
    u.display_name,
    u.portrait_url,
    ga.slug,
    ga.name AS game_name,
    ga.rank_basis,
    ga.guess_cap,
    (SELECT COUNT(*)::int FROM score_likes l WHERE l.score_id = s.score_id) AS like_count,
    EXISTS (
      SELECT 1 FROM score_likes l WHERE l.score_id = s.score_id AND l.user_id = $1
    ) AS liked,
    (SELECT COUNT(*)::int FROM score_comments c WHERE c.score_id = s.score_id) AS comment_count,
    ${viewerPlayed}
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE u.suspended = FALSE
    ${hiddenAuthors}
  ORDER BY s.created_at DESC, s.score_id DESC
  LIMIT 40
`;

const listFriendsFeed = `
  SELECT
    s.score_id,
    s.user_id,
    s.game_id,
    s.puzzle_number,
    s.snippet,
    s.score,
    s.guesses,
    s.solved,
    s.category,
    s.genres,
    s.played_on,
    s.image_url,
    s.caption,
    s.source,
    s.created_at,
    u.handle,
    u.display_name,
    u.portrait_url,
    ga.slug,
    ga.name AS game_name,
    ga.rank_basis,
    ga.guess_cap,
    (SELECT COUNT(*)::int FROM score_likes l WHERE l.score_id = s.score_id) AS like_count,
    EXISTS (
      SELECT 1 FROM score_likes l WHERE l.score_id = s.score_id AND l.user_id = $1
    ) AS liked,
    (SELECT COUNT(*)::int FROM score_comments c WHERE c.score_id = s.score_id) AS comment_count,
    ${viewerPlayed}
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE u.suspended = FALSE
    AND (
      s.user_id = $1
      OR EXISTS (
        SELECT 1 FROM friendships f
        WHERE f.status = 'accepted'
          AND (
            (f.requester_id = $1 AND f.addressee_id = s.user_id)
            OR (f.addressee_id = $1 AND f.requester_id = s.user_id)
          )
      )
    )
    ${hiddenAuthors}
  ORDER BY s.created_at DESC, s.score_id DESC
  LIMIT 40
`;

const listPlayedSlugs = `
  SELECT DISTINCT ga.slug
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.user_id = $1
`;

const findScope = `
  SELECT feed_scope
  FROM users
  WHERE user_id = $1
`;

const dayAverage = `
  SELECT
    ROUND(AVG(s.score)::numeric, 2) AS average_score,
    ROUND(AVG(s.guesses) FILTER (WHERE s.solved AND s.guesses IS NOT NULL)::numeric, 1) AS average_guesses
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  WHERE s.game_id = (SELECT game_id FROM scores WHERE score_id = $1)
    AND s.puzzle_number = (SELECT puzzle_number FROM scores WHERE score_id = $1)
    AND u.suspended = FALSE
`;

const findViewerScore = `
  SELECT
    s.score_id,
    s.puzzle_number,
    s.snippet,
    s.score,
    s.guesses,
    s.solved,
    s.category,
    s.genres,
    s.played_on,
    ga.slug,
    ga.name AS game_name,
    ga.rank_basis,
    ga.guess_cap
  FROM scores s
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.user_id = $1
    AND s.game_id = (SELECT game_id FROM scores WHERE score_id = $2)
    AND s.puzzle_number = (SELECT puzzle_number FROM scores WHERE score_id = $2)
    AND s.score_id <> $2
  ORDER BY s.created_at DESC, s.score_id DESC
  LIMIT 1
`;

const findPost = `
  SELECT
    s.score_id,
    s.user_id,
    s.game_id,
    s.puzzle_number,
    s.snippet,
    s.score,
    s.guesses,
    s.solved,
    s.category,
    s.genres,
    s.played_on,
    s.image_url,
    s.caption,
    s.source,
    s.created_at,
    u.handle,
    u.display_name,
    u.portrait_url,
    ga.slug,
    ga.name AS game_name,
    ga.rank_basis,
    ga.guess_cap,
    (SELECT COUNT(*)::int FROM score_likes l WHERE l.score_id = s.score_id) AS like_count,
    EXISTS (
      SELECT 1 FROM score_likes l WHERE l.score_id = s.score_id AND l.user_id = $1
    ) AS liked,
    (SELECT COUNT(*)::int FROM score_comments c WHERE c.score_id = s.score_id) AS comment_count,
    ${viewerPlayed}
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.score_id = $2
    AND u.suspended = FALSE
    ${hiddenAuthors}
`;

const findScore = `
  SELECT
    s.score_id,
    s.user_id,
    s.puzzle_number,
    u.suspended,
    ga.slug,
    ga.name AS game_name
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE s.score_id = $1
`;

const insertLike = `
  INSERT INTO score_likes (score_id, user_id)
  VALUES ($1, $2)
  ON CONFLICT (score_id, user_id) DO NOTHING
  RETURNING score_id
`;

const deleteLike = `
  DELETE FROM score_likes
  WHERE score_id = $1
    AND user_id = $2
`;

const countLikes = `
  SELECT
    (SELECT COUNT(*)::int FROM score_likes WHERE score_id = $1) AS like_count,
    EXISTS (
      SELECT 1 FROM score_likes WHERE score_id = $1 AND user_id = $2
    ) AS liked
`;

const listComments = `
  SELECT
    c.comment_id,
    c.body,
    c.image_url,
    c.created_at,
    c.user_id,
    u.handle,
    u.display_name,
    u.portrait_url,
    (SELECT COUNT(*)::int FROM comment_likes l WHERE l.comment_id = c.comment_id) AS like_count,
    EXISTS (
      SELECT 1 FROM comment_likes l WHERE l.comment_id = c.comment_id AND l.user_id = $2
    ) AS liked
  FROM score_comments c
  JOIN users u ON u.user_id = c.user_id
  WHERE c.score_id = $1
    AND u.suspended = FALSE
  ORDER BY c.created_at ASC, c.comment_id ASC
`;

const insertComment = `
  INSERT INTO score_comments (score_id, user_id, body, image_url)
  VALUES ($1, $2, $3, $4)
  RETURNING comment_id, body, image_url, created_at, user_id
`;

const findComment = `
  SELECT c.comment_id, c.user_id, c.score_id, u.suspended
  FROM score_comments c
  JOIN users u ON u.user_id = c.user_id
  WHERE c.comment_id = $1
`;

const deleteComment = `
  DELETE FROM score_comments
  WHERE comment_id = $1
    AND user_id = $2
`;

const insertCommentLike = `
  INSERT INTO comment_likes (comment_id, user_id)
  VALUES ($1, $2)
  ON CONFLICT (comment_id, user_id) DO NOTHING
  RETURNING comment_id
`;

const deleteCommentLike = `
  DELETE FROM comment_likes
  WHERE comment_id = $1
    AND user_id = $2
`;

const countCommentLikes = `
  SELECT
    (SELECT COUNT(*)::int FROM comment_likes WHERE comment_id = $1) AS like_count,
    EXISTS (
      SELECT 1 FROM comment_likes WHERE comment_id = $1 AND user_id = $2
    ) AS liked
`;

const insertCommentReport = `
  INSERT INTO comment_reports (comment_id, reporter_id, reason_code, details)
  VALUES ($1, $2, $3, $4)
  ON CONFLICT (comment_id, reporter_id) DO NOTHING
  RETURNING report_id
`;

const listCommentReports = `
  SELECT
    r.report_id,
    r.reason_code,
    r.details,
    r.seen,
    r.hidden,
    r.created_at,
    c.body AS comment_body,
    author.handle AS author_handle,
    author.display_name AS author_name,
    reporter.handle,
    reporter.display_name
  FROM comment_reports r
  JOIN score_comments c ON c.comment_id = r.comment_id
  JOIN users author ON author.user_id = c.user_id
  JOIN users reporter ON reporter.user_id = r.reporter_id
  WHERE r.hidden = $1
  ORDER BY r.created_at DESC, r.report_id DESC
`;

const countUnseenCommentReports = `
  SELECT COUNT(*)::int AS count
  FROM comment_reports
  WHERE seen = FALSE
    AND hidden = FALSE
`;

const markCommentReportsSeen = `
  UPDATE comment_reports
  SET seen = TRUE
  WHERE seen = FALSE
    AND hidden = FALSE
`;

const setCommentReportHidden = `
  UPDATE comment_reports
  SET hidden = $2
  WHERE report_id = $1
  RETURNING report_id, hidden
`;

const findUser = `
  SELECT user_id, handle, display_name, portrait_url
  FROM users
  WHERE user_id = $1
`;

const insertMention = `
  INSERT INTO comment_mentions (comment_id, mentioned_user_id)
  VALUES ($1, $2)
  ON CONFLICT DO NOTHING
`;

const listScoreMentions = `
  SELECT mentioned_user_id
  FROM score_mentions
  WHERE score_id = $1
`;

const deleteScoreMentionsExcept = `
  DELETE FROM score_mentions
  WHERE score_id = $1
    AND NOT (mentioned_user_id = ANY($2::int[]))
`;

const insertScoreMention = `
  INSERT INTO score_mentions (score_id, mentioned_user_id)
  VALUES ($1, $2)
  ON CONFLICT DO NOTHING
`;

const findFriendsByHandles = `
  SELECT u.user_id, u.handle, u.display_name, u.portrait_url
  FROM users u
  JOIN (
    SELECT CASE
      WHEN requester_id = $1 THEN addressee_id
      ELSE requester_id
    END AS user_id
    FROM friendships
    WHERE status = 'accepted'
      AND (requester_id = $1 OR addressee_id = $1)
  ) f ON f.user_id = u.user_id
  WHERE u.suspended = FALSE
    AND u.handle = ANY($2::text[])
`;

const listSonglessPeers = `
  SELECT s.score_id, s.score, s.category, s.genres
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  JOIN games ga ON ga.game_id = s.game_id
  WHERE ga.slug = 'songless'
    AND u.suspended = FALSE
    AND s.game_id = (SELECT game_id FROM scores WHERE score_id = $1)
    AND s.played_on = (SELECT played_on FROM scores WHERE score_id = $1)
`;

const puzzleRank = `
  WITH target AS (
    SELECT
      s.score_id,
      s.game_id,
      s.played_on,
      s.score,
      s.guesses,
      s.solved,
      ga.sort_direction,
      ga.rank_basis,
      ga.guess_cap
    FROM scores s
    JOIN games ga ON ga.game_id = s.game_id
    WHERE s.score_id = $1
  ),
  peers AS (
    SELECT
      s.score_id,
      s.score,
      s.guesses,
      s.solved
    FROM scores s
    JOIN users u ON u.user_id = s.user_id
    JOIN target t ON t.game_id = s.game_id AND t.played_on = s.played_on
    WHERE u.suspended = FALSE
  ),
  ordered AS (
    SELECT
      p.score_id,
      ROW_NUMBER() OVER (
        ORDER BY
          CASE
            WHEN (SELECT rank_basis FROM target) = 'guesses' THEN
              CASE
                WHEN p.solved THEN 0
                ELSE 1
              END
            ELSE 0
          END ASC,
          CASE
            WHEN (SELECT rank_basis FROM target) = 'guesses'
              AND (SELECT sort_direction FROM target) = 'lower'
            THEN COALESCE(
              p.guesses,
              CASE
                WHEN (SELECT guess_cap FROM target) IS NULL THEN 2147483647
                ELSE (SELECT guess_cap FROM target) + 1
              END
            )
          END ASC NULLS LAST,
          CASE
            WHEN (SELECT rank_basis FROM target) = 'score'
              AND (SELECT sort_direction FROM target) = 'lower'
            THEN p.score
          END ASC NULLS LAST,
          CASE
            WHEN (SELECT rank_basis FROM target) = 'score'
              AND (SELECT sort_direction FROM target) <> 'lower'
            THEN p.score
          END DESC NULLS LAST,
          p.score_id ASC
      ) AS rank
    FROM peers p
  )
  SELECT rank
  FROM ordered
  WHERE score_id = $1
`;

module.exports = {
  listFeed,
  listFriendsFeed,
  listPlayedSlugs,
  findScope,
  findViewerScore,
  dayAverage,
  findPost,
  findScore,
  insertLike,
  deleteLike,
  countLikes,
  listComments,
  insertComment,
  findComment,
  deleteComment,
  insertCommentLike,
  deleteCommentLike,
  countCommentLikes,
  insertCommentReport,
  listCommentReports,
  countUnseenCommentReports,
  markCommentReportsSeen,
  setCommentReportHidden,
  findUser,
  insertMention,
  listScoreMentions,
  deleteScoreMentionsExcept,
  insertScoreMention,
  findFriendsByHandles,
  puzzleRank,
  listSonglessPeers,
};
