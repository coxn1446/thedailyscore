const { isDbHealthy, query } = require('../db');
const feedQueries = require('../queries/feedQueries');
const blockQueries = require('../queries/blockQueries');
const scoreQueries = require('../queries/scoreQueries');
const pushService = require('./pushService');
const notificationService = require('./notificationService');
const {
  COMMENT_REPORT_DETAILS_MAX,
  COMMENT_REPORT_OTHER,
  COMMENT_REPORT_OTHER_MIN,
  isReasonCode,
} = require('../constants/commentReportReasons');
const { normalizeImageUrl } = require('../utils/imageUrl');
const { songless } = require('../parsers');

const DB_REQUIRED = 'Database is unavailable. Start Postgres and apply server/db/schema.sql.';
const COMMENT_LIMIT = 500;
const CAPTION_LIMIT = 280;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const requireDb = () => {
  if (!isDbHealthy()) httpError(503, DB_REQUIRED);
};

const puzzlePlace = async (scoreId) => {
  const ranked = await one(feedQueries.puzzleRank, [scoreId]);
  return ranked?.rank == null ? null : Number(ranked.rank);
};

const songlessPodiumRank = async (scoreId) => {
  const { rows } = await query(feedQueries.listSonglessPeers, [scoreId]);
  if (!rows.length) return null;
  const ranked = rows
    .map((row) => ({
      score_id: Number(row.score_id),
      ...songless.tallyRow(row),
    }))
    .sort((a, b) => a.points - b.points || b.filed - a.filed || a.score_id - b.score_id);
  const index = ranked.findIndex((row) => row.score_id === Number(scoreId));
  return index < 0 ? null : index + 1;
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

const presentUser = (row) => ({
  user_id: Number(row.user_id),
  handle: row.handle || null,
  display_name: row.display_name || null,
  portrait_url: row.portrait_url || null,
});

const songlessPoints = (row) => {
  if (!row || row.slug !== 'songless') return null;
  return songless.tallyRow(row).points;
};

const presentPost = (row, extras = {}) => {
  const points = songlessPoints(row);
  return {
    score_id: Number(row.score_id),
    puzzle_number: Number(row.puzzle_number),
    snippet: row.snippet || '',
    score: points != null ? points : (row.score == null ? null : Number(row.score)),
    guesses: row.guesses == null ? null : Number(row.guesses),
    solved: row.solved !== false && row.solved !== 'f',
    played_on: row.played_on,
    image_url: row.image_url || null,
    caption: row.caption ? String(row.caption) : '',
    source: row.source || 'daily_score',
    created_at: loggedAt(row.created_at),
    like_count: Number(row.like_count) || 0,
    liked: flagged(row.liked),
    comment_count: Number(row.comment_count) || 0,
    user: presentUser(row),
    game: {
      slug: row.slug,
      name: row.game_name,
      rank_basis: row.rank_basis,
      guess_cap: row.guess_cap == null ? null : Number(row.guess_cap),
    },
    featured_trophies: Array.isArray(extras.featured_trophies) ? extras.featured_trophies : [],
    earned_trophies: Array.isArray(extras.earned_trophies) ? extras.earned_trophies : [],
    viewer_played: flagged(row.viewer_played),
    ...(points != null ? { songless_total: true } : {}),
  };
};

const presentComment = (row) => ({
  comment_id: Number(row.comment_id),
  body: row.body,
  image_url: row.image_url || null,
  created_at: row.created_at,
  like_count: Number(row.like_count) || 0,
  liked: flagged(row.liked),
  user: presentUser(row),
});

const requireScore = async (scoreId) => {
  const score = await one(feedQueries.findScore, [scoreId]);
  if (!score || flagged(score.suspended)) httpError(404, 'Score not found');
  return score;
};

const readScope = async (userId, requested) => {
  if (requested === 'friends') {
    if (!userId) httpError(401, 'Not authenticated');
    return 'friends';
  }
  if (requested === 'global' || requested === 'everyone') return 'everyone';
  if (!userId) return 'everyone';
  const row = await one(feedQueries.findScope, [userId]);
  return row?.feed_scope === 'friends' ? 'friends' : 'everyone';
};

const presentDayAverage = (row, game) => ({
  score: row?.average_score == null ? null : Number(row.average_score),
  guesses: row?.average_guesses == null ? null : Number(row.average_guesses),
  solved: true,
  game,
  ...(game?.slug === 'songless' ? { songless_total: true } : {}),
});

const presentViewerScore = (row, extras = {}) => {
  if (!row) return null;
  const points = songlessPoints(row);
  return {
    score_id: Number(row.score_id),
    puzzle_number: Number(row.puzzle_number),
    snippet: row.snippet || '',
    score: points != null ? points : (row.score == null ? null : Number(row.score)),
    guesses: row.guesses == null ? null : Number(row.guesses),
    solved: row.solved !== false && row.solved !== 'f',
    played_on: row.played_on,
    game: {
      slug: row.slug,
      name: row.game_name,
      rank_basis: row.rank_basis,
      guess_cap: row.guess_cap == null ? null : Number(row.guess_cap),
    },
    featured_trophies: Array.isArray(extras.featured_trophies) ? extras.featured_trophies : [],
    earned_trophies: Array.isArray(extras.earned_trophies) ? extras.earned_trophies : [],
    ...(points != null ? { songless_total: true } : {}),
  };
};

const readCaption = (value) => {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') httpError(400, 'Caption is too long');
  const caption = value.trim();
  if (!caption) return null;
  if (caption.length > CAPTION_LIMIT) httpError(400, 'Caption is too long');
  return caption;
};

const playedSlugs = async (userId) => {
  if (!userId) return [];
  const listed = await query(feedQueries.listPlayedSlugs, [userId]);
  return listed.rows.map((row) => row.slug).filter(Boolean);
};

const decoratePosts = async (rows) => {
  const trophyService = require('./trophyService');
  const earnedByScore = await trophyService.earnedForScores(rows.map((row) => row.score_id));
  return rows.map((row) => {
    const earned = earnedByScore.get(Number(row.score_id)) || [];
    return presentPost(row, {
      featured_trophies: trophyService.featureTrophies(earned),
      earned_trophies: earned,
    });
  });
};

const list = async (userId, queryParams = {}) => {
  requireDb();
  const scope = await readScope(userId, queryParams.scope);
  const listed = await query(scope === 'friends' ? feedQueries.listFriendsFeed : feedQueries.listFeed, [userId]);
  return { scope, played: await playedSlugs(userId), posts: await decoratePosts(listed.rows) };
};

const get = async (userId, scoreId) => {
  requireDb();
  const trophyService = require('./trophyService');
  const row = await one(feedQueries.findPost, [userId, scoreId]);
  if (!row) httpError(404, 'Score not found');
  let viewerRow = null;
  if (userId && Number(userId) !== Number(row.user_id)) {
    viewerRow = await one(feedQueries.findViewerScore, [userId, scoreId]);
  }
  const scoreIds = [row.score_id, viewerRow?.score_id].filter((id) => id != null);
  const earnedByScore = await trophyService.earnedForScores(scoreIds);
  const trophiesFor = (id) => {
    const earned = earnedByScore.get(Number(id)) || [];
    return {
      featured_trophies: trophyService.featureTrophies(earned),
      earned_trophies: earned,
    };
  };
  const post = presentPost(row, trophiesFor(row.score_id));
  const viewerScore = presentViewerScore(viewerRow, viewerRow ? trophiesFor(viewerRow.score_id) : {});
  let average;
  if (post.game?.slug === 'songless') {
    const peers = await query(feedQueries.listSonglessPeers, [scoreId]);
    const points = peers.rows.map((peer) => songless.tallyRow(peer).points);
    const mean = points.length
      ? Math.round((points.reduce((sum, value) => sum + value, 0) / points.length) * 100) / 100
      : null;
    average = { average_score: mean, average_guesses: null };
  } else {
    average = await one(feedQueries.dayAverage, [scoreId]);
  }
  post.global_rank = post.game?.slug === 'songless'
    ? await songlessPodiumRank(scoreId)
    : await puzzlePlace(scoreId);
  return {
    post,
    viewer_score: viewerScore,
    day_average: presentDayAverage(average, post.game),
    played: await playedSlugs(userId),
  };
};

const mentionHandles = (text) => {
  const found = new Set();
  const body = typeof text === 'string' ? text : '';
  const pattern = /@([a-z0-9_]{2,32})/gi;
  let match = pattern.exec(body);
  while (match) {
    found.add(match[1].toLowerCase());
    match = pattern.exec(body);
  }
  return [...found];
};

const notifyAuthor = async (kind, score, userId, { commentId = null } = {}) => {
  if (Number(score.user_id) === Number(userId)) return;
  try {
    const actor = await one(feedQueries.findUser, [userId]);
    const payload = {
      authorId: score.user_id,
      scoreId: score.score_id,
      actor,
      gameName: score.game_name || null,
      puzzleNumber: score.puzzle_number == null ? null : Number(score.puzzle_number),
    };
    if (kind === 'like') await pushService.notifyLike(payload);
    else await pushService.notifyComment(payload);
    await notificationService.record({
      userId: score.user_id,
      actorId: userId,
      kind,
      scoreId: score.score_id,
      commentId,
    });
  } catch (err) {
    console.error(kind === 'like' ? 'Like push failed:' : 'Comment push failed:', err.message);
  }
};

const notifyCaptionMentions = async (score, actorId, friends) => {
  if (!friends.length) return;
  try {
    const actor = await one(feedQueries.findUser, [actorId]);
    const label = {
      scoreId: score.score_id,
      actor,
      gameName: score.game_name || null,
      puzzleNumber: score.puzzle_number == null ? null : Number(score.puzzle_number),
    };
    await Promise.all(friends.map(async (friend) => {
      await pushService.notifyMention({ ...label, userId: friend.user_id });
      await notificationService.record({
        userId: friend.user_id,
        actorId,
        kind: 'mention',
        scoreId: score.score_id,
      });
    }));
  } catch (err) {
    console.error('Caption mention failed:', err.message);
  }
};

const syncCaptionMentions = async (userId, score, caption) => {
  const scoreId = Number(score?.score_id);
  if (!scoreId) return;
  const handles = mentionHandles(caption);
  let friends = [];
  if (handles.length) {
    const listed = await query(feedQueries.findFriendsByHandles, [userId, handles]);
    friends = listed.rows.filter((row) => Number(row.user_id) !== Number(userId));
  }
  const existing = await query(feedQueries.listScoreMentions, [scoreId]);
  const previous = new Set(existing.rows.map((row) => Number(row.mentioned_user_id)));
  const ids = friends.map((row) => Number(row.user_id));
  await query(feedQueries.deleteScoreMentionsExcept, [scoreId, ids]);
  await Promise.all(friends.map((friend) => query(feedQueries.insertScoreMention, [scoreId, friend.user_id])));
  const fresh = friends.filter((friend) => !previous.has(Number(friend.user_id)));
  await notifyCaptionMentions(score, userId, fresh);
};

const notifyMentions = async (score, actorId, commentId, friends) => {
  if (!friends.length) return;
  try {
    const actor = await one(feedQueries.findUser, [actorId]);
    const label = {
      scoreId: score.score_id,
      actor,
      gameName: score.game_name || null,
      puzzleNumber: score.puzzle_number == null ? null : Number(score.puzzle_number),
    };
    await Promise.all(friends.map(async (friend) => {
      await query(feedQueries.insertMention, [commentId, friend.user_id]);
      await pushService.notifyMention({ ...label, userId: friend.user_id });
      await notificationService.record({
        userId: friend.user_id,
        actorId,
        kind: 'mention',
        scoreId: score.score_id,
        commentId,
      });
    }));
  } catch (err) {
    console.error('Mention push failed:', err.message);
  }
};

const setLike = async (userId, scoreId, liked) => {
  requireDb();
  const score = await requireScore(scoreId);
  let inserted = false;
  if (liked) {
    const saved = await query(feedQueries.insertLike, [scoreId, userId]);
    inserted = Boolean(saved.rows[0]);
  } else {
    await query(feedQueries.deleteLike, [scoreId, userId]);
  }
  if (inserted) await notifyAuthor('like', score, userId);
  const counts = await one(feedQueries.countLikes, [scoreId, userId]);
  return {
    liked: flagged(counts?.liked),
    like_count: Number(counts?.like_count) || 0,
  };
};

const blockedPair = async (leftId, rightId) => {
  if (!leftId || !rightId || Number(leftId) === Number(rightId)) return false;
  const row = await one(blockQueries.pair, [leftId, rightId]);
  return Boolean(row);
};

const comments = async (scoreId, viewerId = null) => {
  requireDb();
  const score = await requireScore(scoreId);
  if (await blockedPair(viewerId, score.user_id)) httpError(404, 'Score not found');
  const listed = await query(feedQueries.listComments, [scoreId, viewerId || 0]);
  return { comments: listed.rows.map(presentComment) };
};

const requireComment = async (commentId) => {
  const row = await one(feedQueries.findComment, [commentId]);
  if (!row || flagged(row.suspended)) httpError(404, 'Comment not found');
  return row;
};

const setCommentLike = async (userId, commentId, liked) => {
  requireDb();
  const comment = await requireComment(commentId);
  const score = await requireScore(comment.score_id);
  let inserted = false;
  if (liked) {
    const saved = await query(feedQueries.insertCommentLike, [commentId, userId]);
    inserted = Boolean(saved.rows[0]);
  } else {
    await query(feedQueries.deleteCommentLike, [commentId, userId]);
  }
  if (inserted && Number(comment.user_id) !== Number(userId)) {
    try {
      const actor = await one(feedQueries.findUser, [userId]);
      const payload = {
        authorId: comment.user_id,
        scoreId: score.score_id,
        actor,
        gameName: score.game_name || null,
        puzzleNumber: score.puzzle_number == null ? null : Number(score.puzzle_number),
      };
      await pushService.notifyCommentLike(payload);
      await notificationService.record({
        userId: comment.user_id,
        actorId: userId,
        kind: 'comment_like',
        scoreId: score.score_id,
        commentId,
      });
    } catch (err) {
      console.error('Comment like push failed:', err.message);
    }
  }
  const counts = await one(feedQueries.countCommentLikes, [commentId, userId]);
  return {
    liked: flagged(counts?.liked),
    like_count: Number(counts?.like_count) || 0,
  };
};

const reportComment = async (userId, commentId, reason, note) => {
  requireDb();
  await requireComment(commentId);
  if (!isReasonCode(reason)) httpError(400, 'Choose a reason');
  const details = typeof note === 'string' ? note.trim() : '';
  if (details.length > COMMENT_REPORT_DETAILS_MAX) httpError(400, 'Note is too long');
  if (reason === COMMENT_REPORT_OTHER && details.length < COMMENT_REPORT_OTHER_MIN) {
    httpError(400, 'Add a short note');
  }
  const saved = await query(feedQueries.insertCommentReport, [
    commentId,
    userId,
    reason,
    details || null,
  ]);
  const alreadyReported = !saved.rows[0];
  if (!alreadyReported) {
    await notificationService.notifyStaff({ actorId: userId, kind: 'comment_flag' }).catch((err) => {
      console.error('Comment flag notice failed:', err.message);
    });
  }
  return { success: true, alreadyReported };
};

const addComment = async (userId, scoreId, text, imageUrl) => {
  requireDb();
  const score = await requireScore(scoreId);
  if (await blockedPair(userId, score.user_id)) httpError(403, 'You cannot comment on this post');
  const picture = normalizeImageUrl(imageUrl);
  const body = typeof text === 'string' ? text.trim() : '';
  if (!body && !picture) httpError(400, 'Comment is required');
  if (body.length > COMMENT_LIMIT) httpError(400, 'Comment is too long');
  const saved = await one(feedQueries.insertComment, [scoreId, userId, body, picture]);
  const author = await one(feedQueries.findUser, [userId]);
  const handles = mentionHandles(body);
  let mentioned = [];
  if (handles.length) {
    const listed = await query(feedQueries.findFriendsByHandles, [userId, handles]);
    mentioned = listed.rows.filter((row) => Number(row.user_id) !== Number(userId));
  }
  const mentionedIds = new Set(mentioned.map((row) => Number(row.user_id)));
  await notifyMentions(score, userId, saved.comment_id, mentioned);
  if (!mentionedIds.has(Number(score.user_id))) {
    await notifyAuthor('comment', score, userId, { commentId: saved.comment_id });
  }
  return {
    comment: presentComment({
      ...saved,
      handle: author?.handle,
      display_name: author?.display_name,
      portrait_url: author?.portrait_url,
    }),
  };
};

const removeComment = async (userId, commentId) => {
  requireDb();
  const row = await one(feedQueries.findComment, [commentId]);
  if (!row || flagged(row.suspended)) httpError(404, 'Comment not found');
  if (Number(row.user_id) !== Number(userId)) httpError(403, 'Not your comment');
  await query(feedQueries.deleteComment, [commentId, userId]);
  return { ok: true };
};

const setCaption = async (userId, scoreId, text) => {
  requireDb();
  const score = await requireScore(scoreId);
  if (Number(score.user_id) !== Number(userId)) httpError(403, 'Not your score');
  const caption = readCaption(text);
  const saved = await one(scoreQueries.setScoreCaption, [scoreId, userId, caption]);
  if (!saved) httpError(404, 'Score not found');
  await syncCaptionMentions(userId, score, saved.caption || '');
  return { caption: saved.caption || '' };
};

const setImage = async (userId, scoreId, imageUrl) => {
  requireDb();
  const score = await requireScore(scoreId);
  if (Number(score.user_id) !== Number(userId)) httpError(403, 'Not your score');
  const picture = normalizeImageUrl(imageUrl);
  const saved = await one(scoreQueries.setScoreImage, [scoreId, userId, picture]);
  if (!saved) httpError(404, 'Score not found');
  return { image_url: saved.image_url || null };
};

module.exports = {
  list,
  get,
  setLike,
  comments,
  addComment,
  removeComment,
  setCommentLike,
  reportComment,
  setImage,
  setCaption,
  syncCaptionMentions,
  mentionHandles,
};
