-- Admin desk replies stay marked as admin even when that admin also owns the conversation.

ALTER TABLE developer_support_messages
  ADD COLUMN IF NOT EXISTS from_admin BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE developer_support_messages m
SET from_admin = TRUE
FROM developer_support_requests s
WHERE m.support_request_id = s.support_request_id
  AND m.author_user_id <> s.user_id
  AND m.from_admin = FALSE;
