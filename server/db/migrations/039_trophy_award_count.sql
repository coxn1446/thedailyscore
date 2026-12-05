-- Count how many times each trophy has been earned.

ALTER TABLE user_trophies
  ADD COLUMN IF NOT EXISTS award_count INTEGER NOT NULL DEFAULT 1;

ALTER TABLE user_trophies
  DROP CONSTRAINT IF EXISTS user_trophies_award_count_check;

ALTER TABLE user_trophies
  ADD CONSTRAINT user_trophies_award_count_check CHECK (award_count >= 1);
