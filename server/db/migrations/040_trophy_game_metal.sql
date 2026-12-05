-- Game-scoped trophies and gold/silver/bronze podium + new-high awards.
-- Rebuild awards with: npm run trophies:backfill

DELETE FROM user_trophies;

ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_pkey;
DROP INDEX IF EXISTS user_trophies_user_trophy_game_uidx;

ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_id_check;
ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_game_scope_check;

ALTER TABLE user_trophies
  ADD COLUMN IF NOT EXISTS game_id INTEGER REFERENCES games (game_id) ON DELETE CASCADE;

ALTER TABLE user_trophies
  ADD CONSTRAINT user_trophies_id_check CHECK (
    trophy_id IN (
      'first_filing',
      'daily_sweep',
      'week_streak_7',
      'polyglot_5',
      'new_high_gold',
      'new_high_silver',
      'new_high_bronze',
      'podium_gold',
      'podium_silver',
      'podium_bronze'
    )
  );

ALTER TABLE user_trophies
  ADD CONSTRAINT user_trophies_game_scope_check CHECK (
    (
      trophy_id IN ('first_filing', 'daily_sweep', 'week_streak_7', 'polyglot_5')
      AND game_id IS NULL
    )
    OR (
      trophy_id IN (
        'new_high_gold',
        'new_high_silver',
        'new_high_bronze',
        'podium_gold',
        'podium_silver',
        'podium_bronze'
      )
      AND game_id IS NOT NULL
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_user_trophy_game_uidx
  ON user_trophies (user_id, trophy_id, (COALESCE(game_id, 0)));

CREATE INDEX IF NOT EXISTS user_trophies_game_idx
  ON user_trophies (game_id)
  WHERE game_id IS NOT NULL;
