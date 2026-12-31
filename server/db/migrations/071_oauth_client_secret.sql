-- Developer-created partner apps authenticate token exchange with a client secret.
-- Only the SHA-256 hash is stored. The seeded Factoroid row stays a public PKCE client.

ALTER TABLE oauth_clients
  ADD COLUMN IF NOT EXISTS client_secret_hash VARCHAR(64);
