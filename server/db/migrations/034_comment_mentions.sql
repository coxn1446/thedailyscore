-- Mentions in comments: notification kind + comment link + mention rows.

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE notifications
  ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('like', 'comment', 'friend_request', 'mention'));

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS comment_id INTEGER REFERENCES score_comments (comment_id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS comment_mentions (
  comment_id INTEGER NOT NULL REFERENCES score_comments (comment_id) ON DELETE CASCADE,
  mentioned_user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  PRIMARY KEY (comment_id, mentioned_user_id)
);

CREATE INDEX IF NOT EXISTS comment_mentions_user_idx
  ON comment_mentions (mentioned_user_id);
