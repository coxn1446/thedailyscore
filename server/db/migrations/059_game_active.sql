-- A retired game stays in `games` so old scores still open. Inactive rows leave the catalog.

ALTER TABLE games
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE games
SET active = FALSE
WHERE slug = 'hivemind';
