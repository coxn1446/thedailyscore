-- Signed-in readers can ask for a product change from Support.
-- A request stays unseen until an admin opens that desk.

CREATE TABLE IF NOT EXISTS feature_requests (
  feature_request_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  seen BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS feature_requests_user_idx ON feature_requests (user_id);
