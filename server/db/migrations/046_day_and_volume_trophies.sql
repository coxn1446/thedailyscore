-- Games in a day are bronze, silver, and gold. Volume trophies are one-shot totals.

ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_id_check;
ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_game_scope_check;
ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_played_on_scope_check;

DELETE FROM user_trophies
WHERE trophy_id = 'polyglot_5'
  AND played_on IS NULL;

DROP INDEX IF EXISTS user_trophies_user_trophy_game_uidx;
DROP INDEX IF EXISTS user_trophies_polyglot_day_uidx;

UPDATE user_trophies
SET trophy_id = 'day_games_silver'
WHERE trophy_id = 'polyglot_5';

ALTER TABLE user_trophies
  ADD CONSTRAINT user_trophies_id_check CHECK (
    trophy_id IN (
      'first_filing',
      'daily_sweep',
      'week_streak_7',
      'day_games_bronze',
      'day_games_silver',
      'day_games_gold',
      'filed_1',
      'filed_10',
      'filed_100',
      'filed_250',
      'filed_1000',
      'game_filed_1',
      'game_filed_10',
      'game_filed_100',
      'game_filed_250',
      'game_filed_1000',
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
      trophy_id IN (
        'first_filing',
        'daily_sweep',
        'week_streak_7',
        'day_games_bronze',
        'day_games_silver',
        'day_games_gold',
        'filed_1',
        'filed_10',
        'filed_100',
        'filed_250',
        'filed_1000'
      )
      AND game_id IS NULL
    )
    OR (
      trophy_id IN (
        'new_high_gold',
        'new_high_silver',
        'new_high_bronze',
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'game_filed_1',
        'game_filed_10',
        'game_filed_100',
        'game_filed_250',
        'game_filed_1000'
      )
      AND game_id IS NOT NULL
    )
  );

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
      trophy_id NOT IN (
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'day_games_bronze',
        'day_games_silver',
        'day_games_gold'
      )
      AND played_on IS NULL
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_user_trophy_game_uidx
  ON user_trophies (user_id, trophy_id, (COALESCE(game_id, 0)))
  WHERE trophy_id NOT IN (
    'podium_gold',
    'podium_silver',
    'podium_bronze',
    'day_games_bronze',
    'day_games_silver',
    'day_games_gold'
  );

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_day_games_uidx
  ON user_trophies (user_id, trophy_id, played_on)
  WHERE trophy_id IN ('day_games_bronze', 'day_games_silver', 'day_games_gold');
