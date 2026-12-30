const insertReport = `
  INSERT INTO bug_reports (user_id, message, detail)
  VALUES ($1, $2, $3)
  RETURNING bug_report_id, message, detail, seen, created_at
`;

const listReports = `
  SELECT
    b.bug_report_id,
    b.message,
    b.detail,
    b.seen,
    b.reply,
    b.replied_at,
    b.created_at,
    u.handle,
    u.display_name
  FROM bug_reports b
  JOIN users u ON u.user_id = b.user_id
  WHERE b.hidden = $1
  ORDER BY b.created_at DESC, b.bug_report_id DESC
`;

const countUnseen = `
  SELECT COUNT(*)::int AS count
  FROM bug_reports
  WHERE seen = FALSE
    AND hidden = FALSE
`;

const setHidden = `
  UPDATE bug_reports
  SET hidden = $2
  WHERE bug_report_id = $1
  RETURNING bug_report_id, hidden
`;

const markSeen = `
  UPDATE bug_reports
  SET seen = TRUE
  WHERE seen = FALSE
`;

const findReport = `
  SELECT bug_report_id, user_id, message, reply
  FROM bug_reports
  WHERE bug_report_id = $1
`;

const saveReply = `
  UPDATE bug_reports
  SET reply = $2, replied_at = NOW()
  WHERE bug_report_id = $1
  RETURNING bug_report_id, user_id, reply, replied_at
`;

module.exports = {
  insertReport,
  listReports,
  countUnseen,
  markSeen,
  setHidden,
  findReport,
  saveReply,
};
