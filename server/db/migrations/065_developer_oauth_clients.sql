-- Self-serve partner apps. A developer receives a live client_id immediately.
-- Pending apps authorize only the owner. Score posts wait until review binds a catalog slug.

ALTER TABLE oauth_clients
  ALTER COLUMN game_slug DROP NOT NULL;

ALTER TABLE oauth_clients
  ADD COLUMN IF NOT EXISTS owner_user_id INTEGER REFERENCES users (user_id) ON DELETE SET NULL;

ALTER TABLE oauth_clients
  ADD COLUMN IF NOT EXISTS requested_game_name VARCHAR(80);

ALTER TABLE oauth_clients
  ADD COLUMN IF NOT EXISTS review_status VARCHAR(16) NOT NULL DEFAULT 'approved';

ALTER TABLE oauth_clients
  DROP CONSTRAINT IF EXISTS oauth_clients_review_status_check;

ALTER TABLE oauth_clients
  ADD CONSTRAINT oauth_clients_review_status_check
  CHECK (review_status IN ('pending', 'approved'));

CREATE INDEX IF NOT EXISTS oauth_clients_owner_idx
  ON oauth_clients (owner_user_id);

CREATE INDEX IF NOT EXISTS oauth_clients_review_idx
  ON oauth_clients (review_status);

UPDATE oauth_clients
SET
  review_status = 'approved',
  requested_game_name = COALESCE(requested_game_name, name)
WHERE client_id = 'factoroid';
