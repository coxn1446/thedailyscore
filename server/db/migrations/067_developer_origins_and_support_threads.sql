-- Partner apps can register several origins. Developer support is a conversation.

ALTER TABLE oauth_clients
  ADD COLUMN IF NOT EXISTS allowed_origins TEXT[];

UPDATE oauth_clients
SET allowed_origins = ARRAY[allowed_origin]
WHERE allowed_origins IS NULL
  AND allowed_origin IS NOT NULL;

UPDATE oauth_clients
SET allowed_origins = ARRAY[]::TEXT[]
WHERE allowed_origins IS NULL;

ALTER TABLE oauth_clients
  ALTER COLUMN allowed_origins SET NOT NULL;

ALTER TABLE oauth_clients
  DROP COLUMN IF EXISTS allowed_origin;

CREATE TABLE IF NOT EXISTS developer_support_messages (
  message_id SERIAL PRIMARY KEY,
  support_request_id INTEGER NOT NULL REFERENCES developer_support_requests (support_request_id) ON DELETE CASCADE,
  author_user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_support_messages_request_idx
  ON developer_support_messages (support_request_id, created_at, message_id);

INSERT INTO developer_support_messages (support_request_id, author_user_id, body, created_at)
SELECT s.support_request_id, s.user_id, s.body, s.created_at
FROM developer_support_requests s
WHERE NOT EXISTS (
  SELECT 1
  FROM developer_support_messages m
  WHERE m.support_request_id = s.support_request_id
    AND m.author_user_id = s.user_id
    AND m.body = s.body
    AND m.created_at = s.created_at
);

INSERT INTO developer_support_messages (support_request_id, author_user_id, body, created_at)
SELECT
  s.support_request_id,
  COALESCE(
    (SELECT u.user_id FROM users u WHERE u.is_admin = TRUE ORDER BY u.user_id ASC LIMIT 1),
    s.user_id
  ),
  s.reply,
  COALESCE(s.replied_at, s.created_at)
FROM developer_support_requests s
WHERE s.reply IS NOT NULL
  AND BTRIM(s.reply) <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM developer_support_messages m
    WHERE m.support_request_id = s.support_request_id
      AND m.body = s.reply
      AND m.created_at = COALESCE(s.replied_at, s.created_at)
  );
