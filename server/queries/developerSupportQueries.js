const insertRequest = `
  INSERT INTO developer_support_requests (user_id, subject, body)
  VALUES ($1, $2, $3)
  RETURNING support_request_id, user_id, subject, body, seen, reply, replied_at, created_at
`;

const insertMessage = `
  INSERT INTO developer_support_messages (support_request_id, author_user_id, body, from_admin)
  VALUES ($1, $2, $3, $4)
  RETURNING message_id, support_request_id, author_user_id, body, from_admin, created_at
`;

const listForUser = `
  SELECT support_request_id, user_id, subject, body, seen, hidden, reply, replied_at, created_at
  FROM developer_support_requests
  WHERE user_id = $1
  ORDER BY created_at DESC, support_request_id DESC
`;

const listRequests = `
  SELECT
    s.support_request_id,
    s.user_id,
    s.subject,
    s.body,
    s.seen,
    s.reply,
    s.replied_at,
    s.created_at,
    u.handle,
    u.display_name,
    u.portrait_url
  FROM developer_support_requests s
  JOIN users u ON u.user_id = s.user_id
  WHERE s.hidden = $1
  ORDER BY s.created_at DESC, s.support_request_id DESC
`;

const listMessagesForRequests = `
  SELECT
    m.message_id,
    m.support_request_id,
    m.author_user_id,
    m.body,
    m.from_admin,
    m.created_at,
    u.handle,
    u.display_name,
    u.portrait_url,
    u.is_admin
  FROM developer_support_messages m
  JOIN users u ON u.user_id = m.author_user_id
  WHERE m.support_request_id = ANY($1::int[])
  ORDER BY m.created_at ASC, m.message_id ASC
`;

const countUnseen = `
  SELECT COUNT(*)::int AS count
  FROM developer_support_requests
  WHERE seen = FALSE
    AND hidden = FALSE
`;

const setHidden = `
  UPDATE developer_support_requests
  SET hidden = $2
  WHERE support_request_id = $1
  RETURNING support_request_id, hidden
`;

const markSeen = `
  UPDATE developer_support_requests
  SET seen = TRUE
  WHERE seen = FALSE
`;

const findRequest = `
  SELECT support_request_id, user_id, subject, body, reply, hidden
  FROM developer_support_requests
  WHERE support_request_id = $1
`;

const saveReply = `
  UPDATE developer_support_requests
  SET reply = $2, replied_at = NOW()
  WHERE support_request_id = $1
  RETURNING support_request_id, user_id, reply, replied_at
`;

const findAuthor = `
  SELECT user_id, handle, display_name, portrait_url, is_admin
  FROM users
  WHERE user_id = $1
`;

module.exports = {
  insertRequest,
  insertMessage,
  listForUser,
  listRequests,
  listMessagesForRequests,
  countUnseen,
  markSeen,
  setHidden,
  findRequest,
  saveReply,
  findAuthor,
};
