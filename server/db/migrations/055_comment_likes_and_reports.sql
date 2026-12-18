-- Likes on comments, and flags a reader files against a comment.

CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id INTEGER NOT NULL REFERENCES score_comments (comment_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS comment_reports (
  report_id SERIAL PRIMARY KEY,
  comment_id INTEGER NOT NULL REFERENCES score_comments (comment_id) ON DELETE CASCADE,
  reporter_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  reason_code VARCHAR(40) NOT NULL,
  details TEXT,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT comment_reports_reporter_uidx UNIQUE (comment_id, reporter_id),
  CONSTRAINT comment_reports_reason_check CHECK (reason_code IN (
    'spam_scams',
    'harassment_bullying',
    'hate_discrimination',
    'violence_threats',
    'sexual_explicit',
    'self_harm_dangerous',
    'child_safety',
    'illegal_goods',
    'ip_impersonation',
    'age_rating',
    'other'
  )),
  CONSTRAINT comment_reports_details_check CHECK (
    details IS NULL OR char_length(details) <= 2000
  )
);

CREATE INDEX IF NOT EXISTS comment_reports_created_idx
  ON comment_reports (created_at DESC, report_id DESC);

CREATE INDEX IF NOT EXISTS comment_reports_open_idx
  ON comment_reports (seen)
  WHERE hidden = FALSE;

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
    'bug_report'
  ));
