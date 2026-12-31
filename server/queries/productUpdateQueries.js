const listRecent = `
  SELECT update_id, headline, body, git_from, git_to, posted_at
  FROM product_updates
  WHERE posted_at >= NOW() - INTERVAL '24 hours'
  ORDER BY posted_at DESC, update_id DESC
`;

const latestSha = `
  SELECT git_to
  FROM product_updates
  ORDER BY posted_at DESC, update_id DESC
  LIMIT 1
`;

const findById = `
  SELECT update_id, headline, body, git_from, git_to, posted_at
  FROM product_updates
  WHERE update_id = $1
`;

const insertUpdate = `
  INSERT INTO product_updates (headline, body, git_from, git_to)
  VALUES ($1, $2, $3, $4)
  RETURNING update_id, headline, body, git_from, git_to, posted_at
`;

const updateBody = `
  UPDATE product_updates
  SET body = $2
  WHERE update_id = $1
  RETURNING update_id, headline, body, git_from, git_to, posted_at
`;

module.exports = {
  listRecent,
  latestSha,
  findById,
  insertUpdate,
  updateBody,
};
