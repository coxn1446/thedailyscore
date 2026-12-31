const insertNotification = `
  INSERT INTO notifications (user_id, actor_id, kind, score_id, friendship_id, comment_id, body)
  VALUES ($1, $2, $3, $4, $5, $6, $7)
  RETURNING notification_id
`;

const listNotifications = `
  SELECT
    n.notification_id,
    n.kind,
    n.score_id,
    n.friendship_id,
    n.comment_id,
    n.body,
    n.read_at,
    n.created_at,
    a.user_id AS actor_id,
    a.handle,
    a.display_name,
    a.portrait_url,
    f.status AS friendship_status,
    ga.slug,
    ga.name AS game_name,
    s.puzzle_number
  FROM notifications n
  LEFT JOIN users a ON a.user_id = n.actor_id
  LEFT JOIN friendships f ON f.friendship_id = n.friendship_id
  LEFT JOIN scores s ON s.score_id = n.score_id
  LEFT JOIN games ga ON ga.game_id = s.game_id
  WHERE n.user_id = $1
  ORDER BY n.created_at DESC, n.notification_id DESC
  LIMIT 200
`;

const countUnread = `
  SELECT COUNT(*)::int AS count
  FROM notifications
  WHERE user_id = $1
    AND read_at IS NULL
`;

const findPrefs = `
  SELECT
    notifications,
    alert_likes,
    alert_comments,
    alert_mentions,
    alert_friends,
    alert_top_story
  FROM users
  WHERE user_id = $1
`;

const markRead = `
  UPDATE notifications
  SET read_at = NOW()
  WHERE user_id = $1
    AND read_at IS NULL
`;

module.exports = {
  insertNotification,
  listNotifications,
  countUnread,
  findPrefs,
  markRead,
};
