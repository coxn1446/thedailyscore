-- Friends tagged in a score caption. A caption edit notifies only a newly added friend.
-- Caption-only and picture-only updates keep scores.updated_at so they are not a new filing.

CREATE TABLE IF NOT EXISTS score_mentions (
  score_id INTEGER NOT NULL REFERENCES scores (score_id) ON DELETE CASCADE,
  mentioned_user_id INTEGER NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  PRIMARY KEY (score_id, mentioned_user_id)
);

CREATE INDEX IF NOT EXISTS score_mentions_user_idx
  ON score_mentions (mentioned_user_id);

CREATE OR REPLACE FUNCTION set_scores_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.game_id IS DISTINCT FROM OLD.game_id
    OR NEW.puzzle_number IS DISTINCT FROM OLD.puzzle_number
    OR NEW.raw_paste IS DISTINCT FROM OLD.raw_paste
    OR NEW.snippet IS DISTINCT FROM OLD.snippet
    OR NEW.score IS DISTINCT FROM OLD.score
    OR NEW.guesses IS DISTINCT FROM OLD.guesses
    OR NEW.solved IS DISTINCT FROM OLD.solved
    OR NEW.duration_seconds IS DISTINCT FROM OLD.duration_seconds
    OR NEW.hints IS DISTINCT FROM OLD.hints
    OR NEW.category IS DISTINCT FROM OLD.category
    OR NEW.genres IS DISTINCT FROM OLD.genres
    OR NEW.played_on IS DISTINCT FROM OLD.played_on
  THEN
    NEW.updated_at = NOW();
  ELSE
    NEW.updated_at = OLD.updated_at;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS scores_set_updated_at ON scores;
CREATE TRIGGER scores_set_updated_at
  BEFORE UPDATE ON scores
  FOR EACH ROW
  EXECUTE FUNCTION set_scores_updated_at();
