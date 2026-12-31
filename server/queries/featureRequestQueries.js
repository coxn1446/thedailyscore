const insertRequest = `
  INSERT INTO feature_requests (user_id, body)
  VALUES ($1, $2)
  RETURNING feature_request_id, user_id, body, seen, created_at
`;

const listRequests = `
  SELECT
    f.feature_request_id,
    f.body,
    f.seen,
    f.reply,
    f.replied_at,
    f.created_at,
    u.handle,
    u.display_name
  FROM feature_requests f
  JOIN users u ON u.user_id = f.user_id
  WHERE f.hidden = $1
  ORDER BY f.created_at DESC, f.feature_request_id DESC
`;

const countUnseen = `
  SELECT COUNT(*)::int AS count
  FROM feature_requests
  WHERE seen = FALSE
    AND hidden = FALSE
`;

const setHidden = `
  UPDATE feature_requests
  SET hidden = $2
  WHERE feature_request_id = $1
  RETURNING feature_request_id, hidden
`;

const markSeen = `
  UPDATE feature_requests
  SET seen = TRUE
  WHERE seen = FALSE
`;

const findRequest = `
  SELECT feature_request_id, user_id, body, reply
  FROM feature_requests
  WHERE feature_request_id = $1
`;

const saveReply = `
  UPDATE feature_requests
  SET reply = $2, replied_at = NOW()
  WHERE feature_request_id = $1
  RETURNING feature_request_id, user_id, reply, replied_at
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
