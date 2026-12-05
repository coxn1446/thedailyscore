-- Podium awards are one place per reader per game per day, and can demote.
-- Clear podium rows and rebuild with: npm run trophies:backfill

DELETE FROM user_trophies
WHERE trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze');

ALTER TABLE user_trophies
  ADD COLUMN IF NOT EXISTS played_on DATE;

DROP INDEX IF EXISTS user_trophies_user_trophy_game_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_user_trophy_game_uidx
  ON user_trophies (user_id, trophy_id, (COALESCE(game_id, 0)))
  WHERE trophy_id NOT IN ('podium_gold', 'podium_silver', 'podium_bronze');

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_podium_day_uidx
  ON user_trophies (user_id, game_id, played_on)
  WHERE trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze');

ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_played_on_scope_check;

ALTER TABLE user_trophies
  ADD CONSTRAINT user_trophies_played_on_scope_check CHECK (
    (
      trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze')
      AND played_on IS NOT NULL
      AND game_id IS NOT NULL
    )
    OR (
      trophy_id NOT IN ('podium_gold', 'podium_silver', 'podium_bronze')
      AND played_on IS NULL
    )
  );
