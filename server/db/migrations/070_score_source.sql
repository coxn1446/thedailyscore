-- Where a score was filed: daily_score, or the partner site host.

ALTER TABLE scores
  ADD COLUMN IF NOT EXISTS source VARCHAR(253) NOT NULL DEFAULT 'daily_score';

ALTER TABLE scores
  DROP CONSTRAINT IF EXISTS scores_source_check;

ALTER TABLE scores
  ADD CONSTRAINT scores_source_check CHECK (source ~ '^[a-z0-9._:-]{1,253}$');
