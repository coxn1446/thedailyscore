const CLIENT_FIELDS = `
  client_id,
  name,
  game_slug,
  redirect_uris,
  allowed_origins,
  owner_user_id,
  requested_game_name,
  review_status,
  review_note,
  client_secret_hash,
  created_at
`;

const findClient = `
  SELECT ${CLIENT_FIELDS}
  FROM oauth_clients
  WHERE client_id = $1
`;

const listOrigins = `
  SELECT allowed_origins
  FROM oauth_clients
`;

const listClientsForOwner = `
  SELECT ${CLIENT_FIELDS}
  FROM oauth_clients
  WHERE owner_user_id = $1
  ORDER BY created_at DESC, client_id ASC
`;

const insertClient = `
  INSERT INTO oauth_clients (
    client_id, name, game_slug, redirect_uris, allowed_origins,
    owner_user_id, requested_game_name, review_status, client_secret_hash
  )
  VALUES ($1, $2, NULL, $3, $4, $5, $6, 'pending', $7)
  RETURNING ${CLIENT_FIELDS}
`;

const updateClientForOwner = `
  UPDATE oauth_clients
  SET
    name = $3,
    redirect_uris = $4,
    allowed_origins = $5,
    requested_game_name = $6,
    review_status = CASE WHEN review_status = 'rejected' THEN 'pending' ELSE review_status END,
    review_note = CASE WHEN review_status = 'rejected' THEN NULL ELSE review_note END
  WHERE client_id = $1
    AND owner_user_id = $2
  RETURNING ${CLIENT_FIELDS}
`;

const listClientsForAdmin = `
  SELECT
    c.client_id,
    c.name,
    c.game_slug,
    c.redirect_uris,
    c.allowed_origins,
    c.owner_user_id,
    c.requested_game_name,
    c.review_status,
    c.review_note,
    c.created_at,
    u.handle,
    u.display_name
  FROM oauth_clients c
  LEFT JOIN users u ON u.user_id = c.owner_user_id
  ORDER BY
    CASE WHEN c.review_status = 'pending' THEN 0 ELSE 1 END,
    c.created_at DESC,
    c.client_id ASC
`;

const approveClient = `
  UPDATE oauth_clients
  SET
    game_slug = $2,
    review_status = 'approved',
    review_note = NULL
  WHERE client_id = $1
  RETURNING ${CLIENT_FIELDS}
`;

const rejectClient = `
  UPDATE oauth_clients
  SET
    review_status = 'rejected',
    review_note = $2,
    game_slug = NULL
  WHERE client_id = $1
  RETURNING ${CLIENT_FIELDS}
`;

const deleteCodesForClient = `
  DELETE FROM oauth_authorization_codes
  WHERE client_id = $1
`;

const deleteTokensForClient = `
  DELETE FROM oauth_tokens
  WHERE grant_id IN (
    SELECT grant_id FROM oauth_grants WHERE client_id = $1
  )
`;

const deleteGrantsForClient = `
  DELETE FROM oauth_grants
  WHERE client_id = $1
`;

const deleteClientForOwner = `
  DELETE FROM oauth_clients
  WHERE client_id = $1
    AND owner_user_id = $2
  RETURNING client_id
`;

const updateClientSecretForOwner = `
  UPDATE oauth_clients
  SET client_secret_hash = $3
  WHERE client_id = $1
    AND owner_user_id = $2
  RETURNING ${CLIENT_FIELDS}
`;

const listActiveGames = `
  SELECT slug, name
  FROM games
  WHERE active = TRUE
  ORDER BY name ASC, slug ASC
`;

const findActiveGrant = `
  SELECT grant_id, user_id, client_id, scope, created_at, revoked_at
  FROM oauth_grants
  WHERE user_id = $1
    AND client_id = $2
    AND revoked_at IS NULL
`;

const insertGrant = `
  INSERT INTO oauth_grants (user_id, client_id, scope)
  VALUES ($1, $2, $3)
  RETURNING grant_id, user_id, client_id, scope, created_at, revoked_at
`;

const listGrantsForUser = `
  SELECT g.grant_id, g.client_id, g.scope, g.created_at, c.name, c.game_slug
  FROM oauth_grants g
  JOIN oauth_clients c ON c.client_id = g.client_id
  WHERE g.user_id = $1
    AND g.revoked_at IS NULL
  ORDER BY c.name ASC, g.grant_id ASC
`;

const revokeGrant = `
  UPDATE oauth_grants
  SET revoked_at = NOW()
  WHERE grant_id = $1
    AND revoked_at IS NULL
  RETURNING grant_id, user_id, client_id
`;

const revokeUserClientGrant = `
  UPDATE oauth_grants
  SET revoked_at = NOW()
  WHERE user_id = $1
    AND client_id = $2
    AND revoked_at IS NULL
  RETURNING grant_id
`;

const revokeUserGrants = `
  UPDATE oauth_grants
  SET revoked_at = NOW()
  WHERE user_id = $1
    AND revoked_at IS NULL
  RETURNING grant_id
`;

const insertCode = `
  INSERT INTO oauth_authorization_codes (
    code_hash, client_id, user_id, grant_id, redirect_uri, scope, code_challenge, expires_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  RETURNING code_hash, client_id, user_id, grant_id, redirect_uri, scope, code_challenge, expires_at, consumed_at
`;

const findCode = `
  SELECT code_hash, client_id, user_id, grant_id, redirect_uri, scope, code_challenge, expires_at, consumed_at
  FROM oauth_authorization_codes
  WHERE code_hash = $1
`;

const consumeCode = `
  UPDATE oauth_authorization_codes
  SET consumed_at = NOW()
  WHERE code_hash = $1
    AND consumed_at IS NULL
    AND expires_at > NOW()
  RETURNING code_hash, client_id, user_id, grant_id, redirect_uri, scope, code_challenge, expires_at, consumed_at
`;

const insertToken = `
  INSERT INTO oauth_tokens (token_hash, grant_id, kind, expires_at)
  VALUES ($1, $2, $3, $4)
  RETURNING token_hash, grant_id, kind, expires_at, revoked_at
`;

const findToken = `
  SELECT
    t.token_hash,
    t.grant_id,
    t.kind,
    t.expires_at,
    t.revoked_at,
    g.user_id,
    g.client_id,
    g.scope,
    g.revoked_at AS grant_revoked_at,
    c.game_slug,
    c.name AS client_name,
    u.handle,
    u.display_name,
    u.portrait_url,
    u.timezone,
    u.suspended
  FROM oauth_tokens t
  JOIN oauth_grants g ON g.grant_id = t.grant_id
  JOIN oauth_clients c ON c.client_id = g.client_id
  JOIN users u ON u.user_id = g.user_id
  WHERE t.token_hash = $1
`;

const revokeToken = `
  UPDATE oauth_tokens
  SET revoked_at = NOW()
  WHERE token_hash = $1
    AND revoked_at IS NULL
  RETURNING token_hash, grant_id, kind
`;

const revokeGrantTokens = `
  UPDATE oauth_tokens
  SET revoked_at = NOW()
  WHERE grant_id = $1
    AND revoked_at IS NULL
`;

const revokeUserTokens = `
  UPDATE oauth_tokens t
  SET revoked_at = NOW()
  FROM oauth_grants g
  WHERE t.grant_id = g.grant_id
    AND g.user_id = $1
    AND t.revoked_at IS NULL
`;

module.exports = {
  findClient,
  listOrigins,
  listClientsForOwner,
  insertClient,
  updateClientForOwner,
  listClientsForAdmin,
  approveClient,
  rejectClient,
  deleteCodesForClient,
  deleteTokensForClient,
  deleteGrantsForClient,
  deleteClientForOwner,
  updateClientSecretForOwner,
  listActiveGames,
  findActiveGrant,
  insertGrant,
  listGrantsForUser,
  revokeGrant,
  revokeUserClientGrant,
  revokeUserGrants,
  insertCode,
  findCode,
  consumeCode,
  insertToken,
  findToken,
  revokeToken,
  revokeGrantTokens,
  revokeUserTokens,
};
