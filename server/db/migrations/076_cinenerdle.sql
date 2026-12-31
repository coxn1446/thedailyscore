-- CineNerdle Original.
-- Daily score board. Swaps used win, and the lower count wins.
-- #1 is 3 November 2022. Losses, Reversal, community puzzles, and the other modes are not filed.
-- Existing groups get the row turned off until a curator enables it.

INSERT INTO games (slug, name, sort_direction, rank_basis, board, min_entries, resets_at, sort_order, guess_cap, active)
VALUES
  ('cinenerdle', 'CineNerdle', 'lower', 'score', 'daily', NULL, '00:00', 27, NULL, TRUE)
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
WHERE ga.slug = 'cinenerdle'
  AND NOT EXISTS (
    SELECT 1
    FROM group_games gg
    WHERE gg.group_id = g.group_id
      AND gg.game_id = ga.game_id
  );
