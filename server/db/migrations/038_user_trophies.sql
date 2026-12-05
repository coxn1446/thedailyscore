-- Permanent trophy awards for signed-in readers.

CREATE TABLE IF NOT EXISTS user_trophies (
  user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  trophy_id VARCHAR(32) NOT NULL,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_score_id INTEGER REFERENCES scores (score_id) ON DELETE SET NULL,
  PRIMARY KEY (user_id, trophy_id),
  CONSTRAINT user_trophies_id_check CHECK (
    trophy_id IN (
      'first_filing',
      'personal_best',
      'daily_sweep',
      'podium',
      'week_streak_7',
      'polyglot_5'
    )
  )
);

CREATE INDEX IF NOT EXISTS user_trophies_user_awarded_idx
  ON user_trophies (user_id, awarded_at DESC);

CREATE INDEX IF NOT EXISTS user_trophies_score_idx
  ON user_trophies (source_score_id)
  WHERE source_score_id IS NOT NULL;
