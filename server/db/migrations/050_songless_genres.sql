-- One Songless row per player and puzzle. Genres already filed stay as stored.
-- Extra genre rows fold into the earliest score. Likes, comments, and trophies follow it.

ALTER TABLE scores
  ADD COLUMN IF NOT EXISTS genres JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE scores
  DROP CONSTRAINT IF EXISTS scores_genres_check;

ALTER TABLE scores
  ADD CONSTRAINT scores_genres_check CHECK (jsonb_typeof(genres) = 'array');

UPDATE scores s
SET genres = jsonb_build_array(
  jsonb_build_object(
    'category', COALESCE(NULLIF(s.category, ''), 'top-hits'),
    'score', s.score,
    'snippet', s.snippet,
    'solved', s.solved
  )
)
FROM games ga
WHERE s.game_id = ga.game_id
  AND ga.slug = 'songless'
  AND s.genres = '[]'::jsonb;

CREATE TEMP TABLE songless_ranked ON COMMIT DROP AS
SELECT
  s.score_id,
  s.created_at,
  s.snippet,
  s.genres,
  FIRST_VALUE(s.score_id) OVER (
    PARTITION BY s.user_id, s.game_id, s.puzzle_number
    ORDER BY s.created_at ASC, s.score_id ASC
  ) AS keeper_id
FROM scores s
JOIN games ga ON ga.game_id = s.game_id
WHERE ga.slug = 'songless';

CREATE TEMP TABLE songless_folded ON COMMIT DROP AS
SELECT
  keeper_id,
  jsonb_agg(genre ORDER BY created_at ASC, score_id ASC) AS genres,
  LEFT(string_agg(snippet, E'\n' ORDER BY created_at ASC, score_id ASC), 2000) AS snippet
FROM (
  SELECT DISTINCT ON (r.keeper_id, genre->>'category')
    r.keeper_id,
    r.created_at,
    r.score_id,
    COALESCE(genre->>'snippet', r.snippet) AS snippet,
    genre
  FROM songless_ranked r
  CROSS JOIN LATERAL jsonb_array_elements(r.genres) genre
  WHERE genre->>'category' IS NOT NULL
  ORDER BY r.keeper_id, genre->>'category', r.created_at ASC, r.score_id ASC
) picked
GROUP BY keeper_id;

INSERT INTO score_likes (score_id, user_id, created_at)
SELECT r.keeper_id, l.user_id, MIN(l.created_at)
FROM score_likes l
JOIN songless_ranked r ON r.score_id = l.score_id
WHERE r.score_id <> r.keeper_id
GROUP BY r.keeper_id, l.user_id
ON CONFLICT (score_id, user_id) DO NOTHING;

DELETE FROM score_likes l
USING songless_ranked r
WHERE l.score_id = r.score_id
  AND r.score_id <> r.keeper_id;

UPDATE score_comments c
SET score_id = r.keeper_id
FROM songless_ranked r
WHERE c.score_id = r.score_id
  AND r.score_id <> r.keeper_id;

INSERT INTO score_publications (score_id, group_id, created_at)
SELECT r.keeper_id, p.group_id, MIN(p.created_at)
FROM score_publications p
JOIN songless_ranked r ON r.score_id = p.score_id
WHERE r.score_id <> r.keeper_id
GROUP BY r.keeper_id, p.group_id
ON CONFLICT (score_id, group_id) DO NOTHING;

DELETE FROM score_publications p
USING songless_ranked r
WHERE p.score_id = r.score_id
  AND r.score_id <> r.keeper_id;

UPDATE notifications n
SET score_id = r.keeper_id
FROM songless_ranked r
WHERE n.score_id = r.score_id
  AND r.score_id <> r.keeper_id;

UPDATE user_trophies ut
SET source_score_id = r.keeper_id
FROM songless_ranked r
WHERE ut.source_score_id = r.score_id
  AND r.score_id <> r.keeper_id;

DELETE FROM scores s
USING songless_ranked r
WHERE s.score_id = r.score_id
  AND r.score_id <> r.keeper_id;

UPDATE scores s
SET
  genres = f.genres,
  snippet = f.snippet,
  category = ''
FROM songless_folded f
WHERE s.score_id = f.keeper_id;

CREATE INDEX IF NOT EXISTS scores_user_created_idx
  ON scores (user_id, created_at DESC, score_id DESC);
