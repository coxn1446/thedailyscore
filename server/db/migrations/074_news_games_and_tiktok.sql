-- Catalog games record when they were added so News can announce them for that local day.
-- Existing rows are backfilled to a past timestamp so they do not all announce on migrate day.
-- tiktok_posts stores discovered @thedailyscore.site videos for all-day Regular Stories.

ALTER TABLE games
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE games
SET created_at = TIMESTAMPTZ '2020-01-01 00:00:00+00'
WHERE created_at >= TIMESTAMPTZ '2026-12-30 00:00:00+00';

CREATE TABLE IF NOT EXISTS tiktok_posts (
  video_id VARCHAR(32) PRIMARY KEY,
  url TEXT NOT NULL,
  title VARCHAR(280) NOT NULL DEFAULT '',
  posted_at TIMESTAMPTZ NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS tiktok_posts_posted_at_idx
  ON tiktok_posts (posted_at DESC);
