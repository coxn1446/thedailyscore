const upsertStory = `
  INSERT INTO news_stories (story_key, kind, headline, href, score_id)
  VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT (story_key) DO UPDATE
    SET kind = EXCLUDED.kind,
        headline = EXCLUDED.headline,
        href = EXCLUDED.href,
        score_id = EXCLUDED.score_id
  RETURNING story_key, kind, headline, href, score_id, created_at
`;

const findStory = `
  SELECT story_key, kind, headline, href, score_id, created_at
  FROM news_stories
  WHERE story_key = $1
`;

const listEngagement = `
  SELECT
    s.story_key,
    (SELECT COUNT(*)::int FROM news_likes l WHERE l.story_key = s.story_key) AS like_count,
    (SELECT COUNT(*)::int FROM news_comments c WHERE c.story_key = s.story_key) AS comment_count,
    EXISTS (
      SELECT 1 FROM news_likes l WHERE l.story_key = s.story_key AND l.user_id = $2
    ) AS liked
  FROM unnest($1::text[]) AS s(story_key)
`;

const insertLike = `
  INSERT INTO news_likes (story_key, user_id)
  VALUES ($1, $2)
  ON CONFLICT (story_key, user_id) DO NOTHING
  RETURNING story_key
`;

const deleteLike = `
  DELETE FROM news_likes
  WHERE story_key = $1
    AND user_id = $2
`;

const countLikes = `
  SELECT
    (SELECT COUNT(*)::int FROM news_likes WHERE story_key = $1) AS like_count,
    EXISTS (
      SELECT 1 FROM news_likes WHERE story_key = $1 AND user_id = $2
    ) AS liked
`;

const listComments = `
  SELECT
    c.comment_id,
    c.body,
    c.created_at,
    c.user_id,
    u.handle,
    u.display_name,
    u.portrait_url,
    (SELECT COUNT(*)::int FROM news_comment_likes l WHERE l.comment_id = c.comment_id) AS like_count,
    EXISTS (
      SELECT 1 FROM news_comment_likes l WHERE l.comment_id = c.comment_id AND l.user_id = $2
    ) AS liked
  FROM news_comments c
  JOIN users u ON u.user_id = c.user_id
  WHERE c.story_key = $1
    AND u.suspended = FALSE
  ORDER BY c.created_at ASC, c.comment_id ASC
`;

const insertComment = `
  INSERT INTO news_comments (story_key, user_id, body)
  VALUES ($1, $2, $3)
  RETURNING comment_id, body, created_at, user_id
`;

const findComment = `
  SELECT c.comment_id, c.user_id, c.story_key, u.suspended
  FROM news_comments c
  JOIN users u ON u.user_id = c.user_id
  WHERE c.comment_id = $1
`;

const deleteComment = `
  DELETE FROM news_comments
  WHERE comment_id = $1
    AND user_id = $2
`;

const insertCommentLike = `
  INSERT INTO news_comment_likes (comment_id, user_id)
  VALUES ($1, $2)
  ON CONFLICT (comment_id, user_id) DO NOTHING
  RETURNING comment_id
`;

const deleteCommentLike = `
  DELETE FROM news_comment_likes
  WHERE comment_id = $1
    AND user_id = $2
`;

const countCommentLikes = `
  SELECT
    (SELECT COUNT(*)::int FROM news_comment_likes WHERE comment_id = $1) AS like_count,
    EXISTS (
      SELECT 1 FROM news_comment_likes WHERE comment_id = $1 AND user_id = $2
    ) AS liked
`;

const findUser = `
  SELECT user_id, handle, display_name, portrait_url
  FROM users
  WHERE user_id = $1
`;

module.exports = {
  upsertStory,
  findStory,
  listEngagement,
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
  findUser,
};
