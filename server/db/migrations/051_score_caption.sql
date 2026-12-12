-- Optional caption on a filed score. Empty stays null.

ALTER TABLE scores
  ADD COLUMN IF NOT EXISTS caption TEXT;

ALTER TABLE scores
  DROP CONSTRAINT IF EXISTS scores_caption_check;

ALTER TABLE scores
  ADD CONSTRAINT scores_caption_check
  CHECK (caption IS NULL OR char_length(btrim(caption)) BETWEEN 1 AND 280);
