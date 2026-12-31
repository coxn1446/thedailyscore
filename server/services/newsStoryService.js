const { isDbHealthy, query } = require('../db');
const newsStoryQueries = require('../queries/newsStoryQueries');
const newsQueries = require('../queries/newsQueries');
const feedService = require('./feedService');
const productUpdateService = require('./productUpdateService');
const pushService = require('./pushService');
const notificationService = require('./notificationService');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const COMMENT_LIMIT = 500;
const STORY_KEY = /^[A-Za-z0-9:_-]{1,80}$/;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const one = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0] || null;
};

const flagged = (value) => value === true || value === 't';

const loggedAt = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
};

const storyKeyOf = (value) => {
  const key = typeof value === 'string' ? value.trim() : '';
  if (!STORY_KEY.test(key)) httpError(404, 'Story not found');
  return key;
};

const presentUser = (row) => ({
  user_id: Number(row.user_id),
  handle: row.handle || null,
  display_name: row.display_name || null,
  portrait_url: row.portrait_url || null,
});

const presentComment = (row) => ({
  comment_id: Number(row.comment_id),
  body: row.body || '',
  created_at: loggedAt(row.created_at),
  like_count: Number(row.like_count) || 0,
  liked: flagged(row.liked),
  user: presentUser(row),
});

const presentStory = (row, extras = {}) => ({
  id: row.story_key,
  kind: row.kind,
  headline: row.headline,
  href: row.href || null,
  score_id: row.score_id == null ? null : Number(row.score_id),
  created_at: loggedAt(row.created_at),
  like_count: Number(extras.like_count) || 0,
  comment_count: Number(extras.comment_count) || 0,
  liked: flagged(extras.liked),
  game: extras.game || null,
  body: extras.body || '',
});

const rememberStory = async (story) => {
  if (!story?.id || story.score_id) return story;
  await query(newsStoryQueries.upsertStory, [
    story.id,
    story.kind || 'news',
    story.headline || 'The Daily Score',
    story.href || null,
    null,
  ]);
  return story;
};

const attachEngagement = async (edition, viewerId) => {
  const stories = [edition.top, ...(edition.stories || [])].filter(Boolean);
  if (!stories.length) return edition;

  const scoreIds = [...new Set(stories.filter((story) => story.score_id).map((story) => Number(story.score_id)))];
  const newsKeys = [...new Set(stories.filter((story) => !story.score_id).map((story) => story.id))];

  await Promise.all(stories.filter((story) => !story.score_id).map((story) => rememberStory(story)));

  const [scoreRows, newsRows] = await Promise.all([
    scoreIds.length ? query(newsQueries.listScoreEngagement, [scoreIds, viewerId || 0]) : { rows: [] },
    newsKeys.length ? query(newsStoryQueries.listEngagement, [newsKeys, viewerId || 0]) : { rows: [] },
  ]);

  const byScore = new Map(scoreRows.rows.map((row) => [Number(row.score_id), row]));
  const byKey = new Map(newsRows.rows.map((row) => [row.story_key, row]));

  const stamp = (story) => {
    if (!story) return null;
    const row = story.score_id ? byScore.get(Number(story.score_id)) : byKey.get(story.id);
    return {
      ...story,
      like_count: Number(row?.like_count) || 0,
      comment_count: Number(row?.comment_count) || 0,
      liked: flagged(row?.liked),
    };
  };

  return {
    ...edition,
    top: stamp(edition.top),
    stories: (edition.stories || []).map(stamp),
  };
};

const requireNewsStory = async (storyKey) => {
  const row = await one(newsStoryQueries.findStory, [storyKey]);
  if (!row) httpError(404, 'Story not found');
  return row;
};

const get = async (viewerId, rawKey) => {
  requireDb();
  const storyKey = storyKeyOf(rawKey);
  let row = await one(newsStoryQueries.findStory, [storyKey]);
  const update = storyKey.startsWith('update:') ? await productUpdateService.storyForKey(storyKey) : null;
  if (!row && update) {
    await rememberStory(update);
    row = await one(newsStoryQueries.findStory, [storyKey]);
  }
  if (!row) httpError(404, 'Story not found');
  if (row.score_id) {
    const post = await feedService.get(viewerId, Number(row.score_id));
    return { story: presentStory(row, post.post || {}), post: post.post || null };
  }
  const counts = await one(newsStoryQueries.countLikes, [storyKey, viewerId || 0]);
  const comments = await query(newsStoryQueries.listComments, [storyKey, viewerId || 0]);
  const story = presentStory(row, {
    like_count: counts?.like_count,
    comment_count: comments.rows.length,
    liked: counts?.liked,
    game: update?.game || null,
    body: update?.body || '',
  });
  return {
    story: update ? { ...story, kind: update.kind, headline: update.headline, href: update.href } : story,
    comments: comments.rows.map(presentComment),
  };
};

const setLike = async (userId, rawKey, liked) => {
  requireDb();
  const storyKey = storyKeyOf(rawKey);
  const story = await requireNewsStory(storyKey);
  if (story.score_id) return feedService.setLike(userId, Number(story.score_id), liked);
  if (liked) await query(newsStoryQueries.insertLike, [storyKey, userId]);
  else await query(newsStoryQueries.deleteLike, [storyKey, userId]);
  const counts = await one(newsStoryQueries.countLikes, [storyKey, userId]);
  return {
    liked: flagged(counts?.liked),
    like_count: Number(counts?.like_count) || 0,
  };
};

const comments = async (rawKey, viewerId = null) => {
  requireDb();
  const storyKey = storyKeyOf(rawKey);
  const story = await requireNewsStory(storyKey);
  if (story.score_id) return feedService.comments(Number(story.score_id), viewerId);
  const listed = await query(newsStoryQueries.listComments, [storyKey, viewerId || 0]);
  return { comments: listed.rows.map(presentComment) };
};

const addComment = async (userId, rawKey, text) => {
  requireDb();
  const storyKey = storyKeyOf(rawKey);
  const story = await requireNewsStory(storyKey);
  if (story.score_id) return feedService.addComment(userId, Number(story.score_id), text);
  const body = typeof text === 'string' ? text.trim() : '';
  if (!body) httpError(400, 'Comment is required');
  if (body.length > COMMENT_LIMIT) httpError(400, 'Comment is too long');
  const saved = await one(newsStoryQueries.insertComment, [storyKey, userId, body]);
  const author = await one(newsStoryQueries.findUser, [userId]);
  return {
    comment: presentComment({
      ...saved,
      handle: author?.handle,
      display_name: author?.display_name,
      portrait_url: author?.portrait_url,
    }),
  };
};

const requireComment = async (commentId) => {
  const row = await one(newsStoryQueries.findComment, [commentId]);
  if (!row || flagged(row.suspended)) httpError(404, 'Comment not found');
  return row;
};

const setCommentLike = async (userId, commentId, liked) => {
  requireDb();
  const comment = await requireComment(commentId);
  if (liked) await query(newsStoryQueries.insertCommentLike, [commentId, userId]);
  else await query(newsStoryQueries.deleteCommentLike, [commentId, userId]);
  const counts = await one(newsStoryQueries.countCommentLikes, [commentId, userId]);
  return {
    liked: flagged(counts?.liked),
    like_count: Number(counts?.like_count) || 0,
  };
};

const removeComment = async (userId, commentId) => {
  requireDb();
  const row = await one(newsStoryQueries.findComment, [commentId]);
  if (!row) httpError(404, 'Comment not found');
  if (Number(row.user_id) !== Number(userId)) httpError(403, 'Not your comment');
  await query(newsStoryQueries.deleteComment, [commentId, userId]);
  return { success: true };
};

const updateNotes = async (user, rawKey, body) => {
  requireDb();
  if (user?.is_admin !== true) httpError(403, 'Not an admin');
  const storyKey = storyKeyOf(rawKey);
  const update = await productUpdateService.updateNotes(storyKey, body);
  await rememberStory(update);
  return get(user.user_id, storyKey);
};

const notifyAuthor = async () => {
  // Stories without a score have no author to notify.
};

module.exports = {
  attachEngagement,
  rememberStory,
  get,
  setLike,
  comments,
  addComment,
  setCommentLike,
  removeComment,
  updateNotes,
  notifyAuthor,
  storyKeyOf,
};
