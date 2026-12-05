-- Songless (lessgames). One catalog game; genre list is scores.category.
-- Existing groups get the row turned off until a curator enables it.

ALTER TABLE scores
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT '';

ALTER TABLE scores
  DROP CONSTRAINT IF EXISTS scores_category_check;

ALTER TABLE scores
  ADD CONSTRAINT scores_category_check
  CHECK (category IN ('', 'top-hits', 'pop', 'rock', 'hip-hop', 'edm'));

DROP INDEX IF EXISTS scores_user_game_puzzle_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS scores_user_game_puzzle_category_uidx
  ON scores (user_id, game_id, puzzle_number, category);

INSERT INTO games (slug, name, sort_direction, rank_basis, board, min_entries, resets_at, sort_order, guess_cap)
VALUES
  ('songless', 'Songless', 'lower', 'score', 'daily', NULL, '00:00', 17, NULL)
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  sort_direction = EXCLUDED.sort_direction,
  rank_basis = EXCLUDED.rank_basis,
  board = EXCLUDED.board,
  min_entries = EXCLUDED.min_entries,
  resets_at = EXCLUDED.resets_at,
  sort_order = EXCLUDED.sort_order,
  guess_cap = EXCLUDED.guess_cap;

INSERT INTO group_games (group_id, game_id, enabled)
SELECT g.group_id, ga.game_id, FALSE
FROM groups g
CROSS JOIN games ga
WHERE ga.slug = 'songless'
  AND NOT EXISTS (
    SELECT 1
    FROM group_games gg
    WHERE gg.group_id = g.group_id
      AND gg.game_id = ga.game_id
  );
