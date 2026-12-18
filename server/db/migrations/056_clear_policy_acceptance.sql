-- The Terms and Privacy Policy changed on December 17, 2026.
-- Existing accounts accept the current versions the next time they are signed in.

UPDATE users
SET
  tos_accepted_version = NULL,
  privacy_accepted_version = NULL,
  updated_at = NOW();
