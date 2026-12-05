-- 5 Games Played Today is the fifth score filed on a puzzle day.
-- Drop the one-shot lifetime rows and attach the seal to each day's fifth post.

DELETE FROM user_trophies
WHERE trophy_id = 'polyglot_5';

ALTER TABLE user_trophies DROP CONSTRAINT IF EXISTS user_trophies_played_on_scope_check;

ALTER TABLE user_trophies
  ADD CONSTRAINT user_trophies_played_on_scope_check CHECK (
    (
      trophy_id IN ('podium_gold', 'podium_silver', 'podium_bronze')
      AND played_on IS NOT NULL
      AND game_id IS NOT NULL
    )
    OR (
      trophy_id = 'polyglot_5'
      AND played_on IS NOT NULL
      AND game_id IS NULL
    )
    OR (
      trophy_id NOT IN (
        'podium_gold',
        'podium_silver',
        'podium_bronze',
        'polyglot_5'
      )
      AND played_on IS NULL
    )
  );

DROP INDEX IF EXISTS user_trophies_user_trophy_game_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_user_trophy_game_uidx
  ON user_trophies (user_id, trophy_id, (COALESCE(game_id, 0)))
  WHERE trophy_id NOT IN (
    'podium_gold',
    'podium_silver',
    'podium_bronze',
    'polyglot_5'
  );

CREATE UNIQUE INDEX IF NOT EXISTS user_trophies_polyglot_day_uidx
  ON user_trophies (user_id, played_on)
  WHERE trophy_id = 'polyglot_5';

INSERT INTO user_trophies (
  user_id, trophy_id, source_score_id, awarded_at, award_count, game_id, played_on
)
SELECT
  ranked.user_id,
  'polyglot_5',
  ranked.score_id,
  ranked.created_at,
  1,
  NULL,
  ranked.played_on
FROM (
  SELECT
    s.user_id,
    s.score_id,
    s.created_at,
    s.played_on,
    ROW_NUMBER() OVER (
      PARTITION BY s.user_id, s.played_on
      ORDER BY s.created_at ASC, s.score_id ASC
    ) AS nth
  FROM scores s
  JOIN users u ON u.user_id = s.user_id
  WHERE u.suspended = FALSE
    AND s.played_on IS NOT NULL
) ranked
WHERE ranked.nth = 5;
