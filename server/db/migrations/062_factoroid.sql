-- Factoroid. Daily points board; the printed total out of 1000 wins when it is higher.
-- The share prints a weekday, month, and day. The puzzle number is that date as YYYYMMDD.
-- First listed day for all-time possible days is 16 December 2026.
-- Existing groups get the row turned off until a curator enables it.

INSERT INTO games (slug, name, sort_direction, rank_basis, board, min_entries, resets_at, sort_order, guess_cap, active)
VALUES
  ('factoroid', 'Factoroid', 'higher', 'score', 'daily', NULL, '00:00', 23, NULL, TRUE)
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  sort_direction = EXCLUDED.sort_direction,
  rank_basis = EXCLUDED.rank_basis,
  board = EXCLUDED.board,
  min_entries = EXCLUDED.min_entries,
  resets_at = EXCLUDED.resets_at,
  sort_order = EXCLUDED.sort_order,
  guess_cap = EXCLUDED.guess_cap,
  active = EXCLUDED.active;

INSERT INTO group_games (group_id, game_id, enabled)
SELECT g.group_id, ga.game_id, FALSE
FROM groups g
CROSS JOIN games ga
WHERE ga.slug = 'factoroid'
  AND NOT EXISTS (
    SELECT 1
    FROM group_games gg
    WHERE gg.group_id = g.group_id
      AND gg.game_id = ga.game_id
  );
