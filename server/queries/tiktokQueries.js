const latestFetch = `
  SELECT MAX(fetched_at) AS fetched_at
  FROM tiktok_posts
`;

const upsertPost = `
  INSERT INTO tiktok_posts (video_id, url, title, posted_at, fetched_at)
  VALUES ($1, $2, $3, $4, NOW())
  ON CONFLICT (video_id) DO UPDATE
    SET url = EXCLUDED.url,
        title = EXCLUDED.title,
        posted_at = EXCLUDED.posted_at,
        fetched_at = NOW()
`;

const listPostedToday = `
  SELECT video_id, url, title, posted_at
  FROM tiktok_posts
  WHERE (posted_at AT TIME ZONE $1)::date = (NOW() AT TIME ZONE $1)::date
  ORDER BY posted_at DESC, video_id DESC
`;

module.exports = {
  latestFetch,
  upsertPost,
  listPostedToday,
};
