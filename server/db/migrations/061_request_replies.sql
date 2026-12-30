-- Admins can reply to a game request, a feature request, or a bug report.
-- The filer gets an in-app notice, and a push when account notifications are on.

ALTER TABLE game_requests
  ADD COLUMN IF NOT EXISTS reply TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;

ALTER TABLE feature_requests
  ADD COLUMN IF NOT EXISTS reply TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;

ALTER TABLE bug_reports
  ADD COLUMN IF NOT EXISTS reply TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS body TEXT;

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
    'game_request_reply',
    'feature_request_reply',
    'bug_report_reply'
  ));
