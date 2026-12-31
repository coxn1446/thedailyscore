-- Factoroid stays in `games` so old scores still open. Inactive rows leave the catalog.

UPDATE games
SET active = FALSE
WHERE slug = 'factoroid';
