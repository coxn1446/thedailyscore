const insertRequest = `
  INSERT INTO game_requests (user_id, game_name, note)
  VALUES ($1, $2, $3)
  RETURNING request_id, user_id, game_name, note, seen, created_at
`;

const listRequests = `
  SELECT
    r.request_id,
    r.game_name,
    r.note,
    r.seen,
    r.reply,
    r.replied_at,
    r.created_at,
    u.handle,
    u.display_name
  FROM game_requests r
  JOIN users u ON u.user_id = r.user_id
  WHERE r.hidden = $1
  ORDER BY r.created_at DESC, r.request_id DESC
`;

const countUnseen = `
  SELECT COUNT(*)::int AS count
  FROM game_requests
  WHERE seen = FALSE
    AND hidden = FALSE
`;

const setHidden = `
  UPDATE game_requests
  SET hidden = $2
  WHERE request_id = $1
  RETURNING request_id, hidden
`;

const markSeen = `
  UPDATE game_requests
  SET seen = TRUE
  WHERE seen = FALSE
`;

const findRequest = `
  SELECT request_id, user_id, game_name, reply
  FROM game_requests
  WHERE request_id = $1
`;

const saveReply = `
  UPDATE game_requests
  SET reply = $2, replied_at = NOW()
  WHERE request_id = $1
  RETURNING request_id, user_id, reply, replied_at
`;

module.exports = {
  insertRequest,
  listRequests,
  countUnseen,
  markSeen,
  setHidden,
  findRequest,
  saveReply,
};
