-- Signed-in developers can ask for help. Admins reply on the Admin desk.
-- Review can mark an app Not Approved and store the message sent back.

CREATE TABLE IF NOT EXISTS developer_support_requests (
  support_request_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  reply TEXT,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_support_requests_user_idx
  ON developer_support_requests (user_id);

ALTER TABLE oauth_clients
  ADD COLUMN IF NOT EXISTS review_note TEXT;

ALTER TABLE oauth_clients
  DROP CONSTRAINT IF EXISTS oauth_clients_review_status_check;

ALTER TABLE oauth_clients
  ADD CONSTRAINT oauth_clients_review_status_check
  CHECK (review_status IN ('pending', 'approved', 'rejected'));

ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS notifications_kind_check;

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
    'developer_support_reply'
  ));
