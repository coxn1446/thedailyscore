const { isDbHealthy, query } = require('../db');
const notificationQueries = require('../queries/notificationQueries');
const userQueries = require('../queries/userQueries');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const KINDS = new Set([
  'like',
  'comment',
  'comment_like',
  'comment_flag',
  'friend_request',
  'mention',
  'friend_accept',
  'game_request',
  'feature_request',
  'bug_report',
  'developer_support',
  'game_request_reply',
  'feature_request_reply',
  'bug_report_reply',
  'developer_support_reply',
  'top_story',
]);

const KIND_PREF = {
  like: 'alert_likes',
  comment: 'alert_comments',
  comment_like: 'alert_likes',
  mention: 'alert_mentions',
  friend_request: 'alert_friends',
  friend_accept: 'alert_friends',
  top_story: 'alert_top_story',
};
const STAFF_KINDS = new Set(['game_request', 'feature_request', 'bug_report', 'comment_flag', 'developer_support']);
const LIST_LIMIT = 50;
const NAMED_ACTORS = 2;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const onePref = async (userId) => {
  const result = await query(notificationQueries.findPrefs, [userId]);
  return result.rows[0] || null;
};

const loggedAt = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
};

const presentActor = (row) => {
  if (!row?.actor_id) return null;
  return {
    user_id: Number(row.actor_id),
    handle: row.handle || null,
    display_name: row.display_name || null,
    portrait_url: row.portrait_url || null,
  };
};

const presentGame = (row) => {
  if (!row?.slug) return null;
  return {
    slug: row.slug,
    name: row.game_name,
    puzzle_number: row.puzzle_number == null ? null : Number(row.puzzle_number),
  };
};

const present = (row) => ({
  notification_id: Number(row.notification_id),
  kind: row.kind,
  score_id: row.score_id == null ? null : Number(row.score_id),
  friendship_id: row.friendship_id == null ? null : Number(row.friendship_id),
  friendship_status: row.friendship_status || null,
  comment_id: row.comment_id == null ? null : Number(row.comment_id),
  body: row.body ? String(row.body) : '',
  read: Boolean(row.read_at),
  created_at: loggedAt(row.created_at),
  game: presentGame(row),
  actor: presentActor(row),
  actors: undefined,
  others_count: undefined,
});

const record = async ({
  userId,
  actorId,
  kind,
  scoreId = null,
  friendshipId = null,
  commentId = null,
  body = null,
}) => {
  requireDb();
  if (!KINDS.has(kind)) return null;
  if (!userId || Number(userId) === Number(actorId)) return null;
  const prefs = await onePref(userId);
  if (!prefs || prefs.notifications === false || prefs.notifications === 'f') return null;
  const flag = KIND_PREF[kind];
  if (flag && (prefs[flag] === false || prefs[flag] === 'f')) return null;
  const note = typeof body === 'string' && body.trim() ? body.trim() : null;
  const saved = await query(notificationQueries.insertNotification, [
    userId,
    actorId || null,
    kind,
    scoreId || null,
    friendshipId || null,
    commentId || null,
    note,
  ]);
  return saved.rows[0] || null;
};

const groupLikes = (rows) => {
  const items = [];
  const likeGroups = new Map();
  const order = [];

  rows.forEach((row) => {
    if (row.kind !== 'like' || row.score_id == null) {
      order.push({ type: 'single', row });
      return;
    }
    const key = String(row.score_id);
    if (!likeGroups.has(key)) {
      likeGroups.set(key, []);
      order.push({ type: 'like', key });
    }
    likeGroups.get(key).push(row);
  });

  order.forEach((entry) => {
    if (entry.type === 'single') {
      items.push(present(entry.row));
      return;
    }
    const group = likeGroups.get(entry.key) || [];
    if (!group.length) return;
    const newest = group[0];
    const actors = [];
    const seen = new Set();
    group.forEach((row) => {
      const actor = presentActor(row);
      if (!actor?.user_id || seen.has(actor.user_id)) return;
      seen.add(actor.user_id);
      actors.push(actor);
    });
    const named = actors.slice(0, NAMED_ACTORS);
    items.push({
      notification_id: Number(newest.notification_id),
      kind: 'like',
      score_id: Number(newest.score_id),
      friendship_id: null,
      friendship_status: null,
      comment_id: null,
      read: group.every((row) => Boolean(row.read_at)),
      created_at: loggedAt(newest.created_at),
      game: presentGame(newest),
      actor: named[0] || null,
      actors: named,
      others_count: Math.max(0, actors.length - named.length),
    });
  });

  return items.slice(0, LIST_LIMIT);
};

const unreadGroups = (rows) => {
  const unread = rows.filter((row) => !row.read_at);
  const likeKeys = new Set();
  let count = 0;
  unread.forEach((row) => {
    if (row.kind === 'like' && row.score_id != null) {
      const key = String(row.score_id);
      if (likeKeys.has(key)) return;
      likeKeys.add(key);
      count += 1;
      return;
    }
    count += 1;
  });
  return count;
};

const list = async (userId) => {
  requireDb();
  const listed = await query(notificationQueries.listNotifications, [userId]);
  return { notifications: groupLikes(listed.rows) };
};

const unreadCount = async (userId) => {
  requireDb();
  const listed = await query(notificationQueries.listNotifications, [userId]);
  return { count: unreadGroups(listed.rows) };
};

const markRead = async (userId) => {
  requireDb();
  await query(notificationQueries.markRead, [userId]);
  return { count: 0 };
};

const notifyStaff = async ({ actorId, kind }) => {
  requireDb();
  if (!STAFF_KINDS.has(kind) || !actorId) return { notified: 0 };
  const actor = await query(userQueries.findById, [actorId]);
  const admins = await query(userQueries.listAdminIds);
  const recipients = admins.rows
    .map((row) => Number(row.user_id))
    .filter((id) => Number.isInteger(id) && id > 0 && id !== Number(actorId));
  for (const userId of recipients) {
    await record({ userId, actorId, kind });
  }
  const pushService = require('./pushService');
  await pushService.notifyAdminRequest({
    adminIds: recipients,
    actor: actor.rows[0] || null,
    kind,
  });
  return { notified: recipients.length };
};

const REPLY_KINDS = new Set(['game_request_reply', 'feature_request_reply', 'bug_report_reply', 'developer_support_reply']);

const notifyReply = async ({ userId, actorId, kind, body }) => {
  requireDb();
  if (!REPLY_KINDS.has(kind) || !userId) return null;
  const saved = await record({ userId, actorId, kind, body });
  const actor = actorId ? await query(userQueries.findById, [actorId]) : { rows: [] };
  const pushService = require('./pushService');
  await pushService.notifyRequestReply({
    userId,
    actor: actor.rows[0] || null,
    kind,
    body,
  });
  return saved;
};

module.exports = {
  record,
  notifyStaff,
  notifyReply,
  list,
  unreadCount,
  markRead,
  groupLikes,
  unreadGroups,
};
