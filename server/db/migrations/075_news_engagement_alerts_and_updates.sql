-- News likes and comments, product-update stories, top-story notices, and per-type notification flags.
-- Existing accounts accept the Privacy Policy dated December 31, 2026 on the next sign-in.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS alert_likes BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS alert_comments BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS alert_mentions BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS alert_friends BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS alert_top_story BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS product_updates (
  update_id SERIAL PRIMARY KEY,
  headline VARCHAR(280) NOT NULL,
  body TEXT NOT NULL,
  git_from VARCHAR(64),
  git_to VARCHAR(64) NOT NULL,
  posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS product_updates_posted_at_idx
  ON product_updates (posted_at DESC);

CREATE TABLE IF NOT EXISTS news_stories (
  story_key VARCHAR(80) PRIMARY KEY,
  kind VARCHAR(32) NOT NULL,
  headline VARCHAR(280) NOT NULL,
  href TEXT,
  score_id INTEGER REFERENCES scores (score_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS news_likes (
  story_key VARCHAR(80) NOT NULL REFERENCES news_stories (story_key) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_key, user_id)
);

CREATE TABLE IF NOT EXISTS news_comments (
  comment_id SERIAL PRIMARY KEY,
  story_key VARCHAR(80) NOT NULL REFERENCES news_stories (story_key) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT news_comments_body_check CHECK (
    char_length(btrim(body)) >= 1
    AND char_length(btrim(body)) <= 500
  )
);

CREATE INDEX IF NOT EXISTS news_comments_story_created_idx
  ON news_comments (story_key, created_at, comment_id);

CREATE TABLE IF NOT EXISTS news_comment_likes (
  comment_id INTEGER NOT NULL REFERENCES news_comments (comment_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS news_top_notices (
  story_id VARCHAR(80) PRIMARY KEY,
  notified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE notifications
  ADD CONSTRAINT notifications_kind_check CHECK (kind IN (
    'like',
    'comment',
    'comment_like',
    'comment_flag',
    'friend_request',
    'mention',
    'friend_accept',
    'game_request',
    'feature_request',
    'bug_report',
    'developer_support',
    'game_request_reply',
    'feature_request_reply',
    'bug_report_reply',
    'developer_support_reply',
    'top_story'
  ));

UPDATE users
SET
  privacy_accepted_version = NULL,
  updated_at = NOW();
