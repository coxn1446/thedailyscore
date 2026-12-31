const claimNotice = `
  INSERT INTO news_top_notices (story_id)
  VALUES ($1)
  ON CONFLICT (story_id) DO NOTHING
  RETURNING story_id
`;

const listRecipients = `
  SELECT user_id
  FROM users
  WHERE notifications = TRUE
    AND alert_top_story = TRUE
    AND suspended = FALSE
    AND ($1::int IS NULL OR user_id <> $1)
`;

module.exports = {
  claimNotice,
  listRecipients,
};
