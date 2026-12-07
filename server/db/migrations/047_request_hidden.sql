-- Admins can hide a request they have addressed. Admin desks can be notified.

ALTER TABLE game_requests
  ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE feature_requests
  ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE bug_reports
  ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE notifications
  ALTER COLUMN kind TYPE VARCHAR(32);

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_kind_check CHECK (kind IN (
    'like',
    'comment',
    'friend_request',
    'mention',
    'friend_accept',
    'game_request',
    'feature_request',
    'bug_report'
  ));
