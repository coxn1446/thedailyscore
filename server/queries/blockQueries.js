const findMine = `
  SELECT 1
  FROM user_blocks
  WHERE blocker_id = $1 AND blocked_id = $2
`;

const pair = `
  SELECT 1
  FROM user_blocks
  WHERE (blocker_id = $1 AND blocked_id = $2)
     OR (blocker_id = $2 AND blocked_id = $1)
  LIMIT 1
`;

const insertBlock = `
  INSERT INTO user_blocks (blocker_id, blocked_id)
  VALUES ($1, $2)
  ON CONFLICT (blocker_id, blocked_id) DO NOTHING
  RETURNING blocker_id, blocked_id, created_at
`;

const deleteBlock = `
  DELETE FROM user_blocks
  WHERE blocker_id = $1 AND blocked_id = $2
`;

const hiddenIds = `
  SELECT blocked_id AS user_id
  FROM user_blocks
  WHERE blocker_id = $1
  UNION
  SELECT blocker_id AS user_id
  FROM user_blocks
  WHERE blocked_id = $1
`;

const listBlocks = `
  SELECT
    u.user_id,
    u.handle,
    u.display_name,
    u.portrait_url,
    b.created_at
  FROM user_blocks b
  JOIN users u ON u.user_id = b.blocked_id
  WHERE b.blocker_id = $1
    AND u.suspended = FALSE
  ORDER BY b.created_at DESC, u.handle ASC
`;

module.exports = {
  findMine,
  pair,
  insertBlock,
  deleteBlock,
  hiddenIds,
  listBlocks,
};
