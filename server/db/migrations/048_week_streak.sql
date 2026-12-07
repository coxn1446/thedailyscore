-- Seven Straight is one row per reader per Monday week.
-- played_on is that Monday. The triggering post is source_score_id.
-- Existing one-shot rows used a null played_on and are rebuilt by trophies:week.

ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_played_on_scope_check;

DELETE FROM user_trophies
WHERE trophy_id = 'week_streak_7';

DROP INDEX IF EXISTS user_trophies_user_trophy_game_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_user_trophy_game_uidx
  ON user_trophies (user_id, trophy_id, (COALESCE(game_id, 0)))
  WHERE trophy_id NOT IN (
    'podium_gold',
    'podium_silver',
    'podium_bronze',
    'day_games_bronze',
    'day_games_silver',
    'day_games_gold',
    'week_streak_7'
  );

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_week_streak_uidx
  ON user_trophies (user_id, trophy_id, played_on)
  WHERE trophy_id = 'week_streak_7';

ALTER TABLE user_trophies
  ADD CONSTRAINT user_trophies_played_on_scope_check CHECK (
    (
      trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze')
      AND played_on IS NOT NULL
      AND game_id IS NOT NULL
    )
    OR (
      trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold')
      AND played_on IS NOT NULL
      AND game_id IS NULL
    )
    OR (
      trophy_id = 'week_streak_7'
      AND played_on IS NOT NULL
      AND game_id IS NULL
    )
    OR (
      trophy_id NOT IN (
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'day_games_bronze',
        'day_games_silver',
        'day_games_gold',
        'week_streak_7'
      )
      AND played_on IS NULL
    )
  );
