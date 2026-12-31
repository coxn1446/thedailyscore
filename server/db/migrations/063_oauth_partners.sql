-- Partner OAuth registry. v1 seeds Factoroid as a public PKCE client.
-- Codes and tokens are stored as SHA-256 hashes. Grants cascade from users.

CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  game_slug VARCHAR(32) NOT NULL REFERENCES games (slug),
  redirect_uris TEXT[] NOT NULL,
  allowed_origin TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO oauth_clients (client_id, name, game_slug, redirect_uris, allowed_origin)
VALUES (
  'factoroid',
  'Factoroid',
  'factoroid',
  ARRAY['https://factoroid.io/oauth/callback'],
  'https://factoroid.io'
)
ON CONFLICT (client_id) DO UPDATE
SET
  name = EXCLUDED.name,
  game_slug = EXCLUDED.game_slug,
  redirect_uris = EXCLUDED.redirect_uris,
  allowed_origin = EXCLUDED.allowed_origin;

CREATE TABLE IF NOT EXISTS oauth_grants (
  grant_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  client_id VARCHAR(64) NOT NULL REFERENCES oauth_clients (client_id),
  scope TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS oauth_grants_active_uidx
  ON oauth_grants (user_id, client_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS oauth_grants_user_idx
  ON oauth_grants (user_id);

CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
  code_hash VARCHAR(64) PRIMARY KEY,
  client_id VARCHAR(64) NOT NULL REFERENCES oauth_clients (client_id),
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  grant_id INTEGER NOT NULL REFERENCES oauth_grants (grant_id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  scope TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS oauth_authorization_codes_user_idx
  ON oauth_authorization_codes (user_id);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  token_hash VARCHAR(64) PRIMARY KEY,
  grant_id INTEGER NOT NULL REFERENCES oauth_grants (grant_id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT oauth_tokens_kind_check CHECK (kind IN ('access', 'refresh'))
);

CREATE INDEX IF NOT EXISTS oauth_tokens_grant_idx
  ON oauth_tokens (grant_id);
