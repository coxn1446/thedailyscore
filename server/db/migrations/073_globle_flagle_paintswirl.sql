-- Globle, Flagle, and PaintSwirl.
-- Globle is a daily guesses board with no cap. Fewer guesses win. The printed date is the puzzle day.
-- First listed day is 26 January 2022.
-- Flagle is a daily guesses board with a cap of 6. Fewer guesses win. #1 is 22 February 2022.
-- PaintSwirl is a daily score board. Higher total out of 300 wins. #1 is 27 November 2026.
-- Existing groups get each row turned off until a curator enables it.

INSERT INTO games (slug, name, sort_direction, rank_basis, board, min_entries, resets_at, sort_order, guess_cap, active)
VALUES
  ('globle', 'Globle', 'lower', 'guesses', 'daily', NULL, '00:00', 24, NULL, TRUE),
  ('flagle', 'Flagle', 'lower', 'guesses', 'daily', NULL, '00:00', 25, 6, TRUE),
  ('paint-swirl', 'PaintSwirl', 'higher', 'score', 'daily', NULL, '00:00', 26, NULL, TRUE)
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
WHERE ga.slug IN ('globle', 'flagle', 'paint-swirl')
  AND NOT EXISTS (
    SELECT 1
    FROM group_games gg
    WHERE gg.group_id = g.group_id
      AND gg.game_id = ga.game_id
  );
