jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

jest.mock('../../server/services/pushService', () => ({
  notifyLike: jest.fn(() => Promise.resolve({ sent: 1 })),
  notifyCommentLike: jest.fn(() => Promise.resolve({ sent: 1 })),
  notifyComment: jest.fn(() => Promise.resolve({ sent: 1 })),
  notifyMention: jest.fn(() => Promise.resolve({ sent: 1 })),
  notifyAdminRequest: jest.fn(() => Promise.resolve({ sent: 1 })),
}));

const { isDbHealthy, query } = require('../../server/db');
const feedQueries = require('../../server/queries/feedQueries');
const blockQueries = require('../../server/queries/blockQueries');
const notificationQueries = require('../../server/queries/notificationQueries');
const scoreQueries = require('../../server/queries/scoreQueries');
const trophyQueries = require('../../server/queries/trophyQueries');
const userQueries = require('../../server/queries/userQueries');
const pushService = require('../../server/services/pushService');
const feedService = require('../../server/services/feedService');

const users = {
  4: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null, suspended: false },
  8: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null, suspended: false },
};

let scores;
let likes;
let commentLikes;
let reports;
let comments;
let nextComment;
let feedScope;
let scoreMentions;
let blocks;

const install = () => {
  query.mockImplementation(async (sql, params) => {
    if (sql === trophyQueries.listForUsers || sql === trophyQueries.listForScores || sql === trophyQueries.listForScore) {
      return { rows: [] };
    }
    if (sql === feedQueries.findScope) {
      return { rows: [{ feed_scope: feedScope }] };
    }
    if (sql === feedQueries.findViewerScore) {
      const [userId, scoreId] = params.map(Number);
      const target = scores.find((row) => row.score_id === scoreId);
      const mine = scores.find((row) => (
        row.user_id === userId
        && target
        && row.puzzle_number === target.puzzle_number
        && row.slug === target.slug
        && row.score_id !== scoreId
      ));
      return { rows: mine ? [{ ...mine, game_name: 'Krillion' }] : [] };
    }
    if (sql === feedQueries.dayAverage) {
      const target = scores.find((row) => row.score_id === Number(params[0]));
      const same = scores.filter((row) => (
        target
        && row.puzzle_number === target.puzzle_number
        && row.slug === target.slug
        && !users[row.user_id].suspended
        && row.score != null
      ));
      const average = same.length ? same.reduce((sum, row) => sum + Number(row.score), 0) / same.length : null;
      return { rows: [{ average_score: average, average_guesses: null }] };
    }
    if (sql === notificationQueries.findPrefs) {
      return { rows: [{ notifications: true, alert_likes: true, alert_comments: true, alert_mentions: true }] };
    }
    if (sql === notificationQueries.insertNotification) return { rows: [{ notification_id: 1 }] };
    if (sql === feedQueries.listFeed || sql === feedQueries.listFriendsFeed || sql === feedQueries.findPost) {
      const readerId = Number(params[0]);
      const only = sql === feedQueries.findPost ? Number(params[1]) : null;
      const friendsOnly = sql === feedQueries.listFriendsFeed;
      const rows = scores
        .filter((row) => only == null || row.score_id === only)
        .filter((row) => !friendsOnly || row.user_id === readerId)
        .filter((row) => !users[row.user_id].suspended)
        .filter((row) => !blocks.some((block) => (
          (block.blocker_id === readerId && block.blocked_id === row.user_id)
          || (block.blocker_id === row.user_id && block.blocked_id === readerId)
        )))
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.score_id - a.score_id)
        .map((row) => ({
          ...row,
          ...users[row.user_id],
          game_name: row.slug === 'songless' ? 'Songless' : 'Krillion',
          like_count: likes.filter((like) => like.score_id === row.score_id).length,
          liked: likes.some((like) => like.score_id === row.score_id && like.user_id === readerId),
          comment_count: comments.filter((comment) => comment.score_id === row.score_id).length,
        }));
      return { rows };
    }
    if (sql === blockQueries.pair) {
      const [left, right] = params.map(Number);
      const hit = blocks.some((block) => (
        (block.blocker_id === left && block.blocked_id === right)
        || (block.blocker_id === right && block.blocked_id === left)
      ));
      return { rows: hit ? [{ ok: 1 }] : [] };
    }
    if (sql === feedQueries.findScore) {
      const score = scores.find((row) => row.score_id === Number(params[0]));
      if (!score) return { rows: [] };
      return {
        rows: [{
          score_id: score.score_id,
          user_id: score.user_id,
          puzzle_number: score.puzzle_number,
          suspended: users[score.user_id].suspended,
          slug: score.slug,
          game_name: 'Krillion',
        }],
      };
    }
    if (sql === feedQueries.puzzleRank) {
      return { rows: [{ rank: 1 }] };
    }
    if (sql === feedQueries.listSonglessPeers) {
      const target = scores.find((row) => row.score_id === Number(params[0]));
      return {
        rows: scores
          .filter((row) => target && row.slug === 'songless' && row.played_on === target.played_on)
          .map((row) => ({
            score_id: row.score_id,
            score: row.score,
            category: row.category,
            genres: row.genres,
          })),
      };
    }
    if (sql === feedQueries.findFriendsByHandles) {
      return { rows: [] };
    }
    if (sql === feedQueries.listScoreMentions) {
      const scoreId = Number(params[0]);
      return { rows: scoreMentions.filter((row) => row.score_id === scoreId) };
    }
    if (sql === feedQueries.deleteScoreMentionsExcept) {
      const scoreId = Number(params[0]);
      const keep = new Set((params[1] || []).map(Number));
      scoreMentions = scoreMentions.filter((row) => row.score_id !== scoreId || keep.has(row.mentioned_user_id));
      return { rows: [] };
    }
    if (sql === feedQueries.insertScoreMention) {
      const row = { score_id: Number(params[0]), mentioned_user_id: Number(params[1]) };
      const known = scoreMentions.some((item) => (
        item.score_id === row.score_id && item.mentioned_user_id === row.mentioned_user_id
      ));
      if (!known) scoreMentions.push(row);
      return { rows: [] };
    }
    if (sql === feedQueries.insertMention) {
      return { rows: [] };
    }
    if (sql === feedQueries.insertLike) {
      const [scoreId, userId] = params.map(Number);
      if (likes.some((like) => like.score_id === scoreId && like.user_id === userId)) return { rows: [] };
      likes.push({ score_id: scoreId, user_id: userId });
      return { rows: [{ score_id: scoreId }] };
    }
    if (sql === feedQueries.deleteLike) {
      const [scoreId, userId] = params.map(Number);
      likes = likes.filter((like) => !(like.score_id === scoreId && like.user_id === userId));
      return { rows: [] };
    }
    if (sql === feedQueries.countLikes) {
      const [scoreId, userId] = params.map(Number);
      return {
        rows: [{
          like_count: likes.filter((like) => like.score_id === scoreId).length,
          liked: likes.some((like) => like.score_id === scoreId && like.user_id === userId),
        }],
      };
    }
    if (sql === feedQueries.listComments) {
      const scoreId = Number(params[0]);
      const viewerId = Number(params[1]);
      return {
        rows: comments
          .filter((comment) => comment.score_id === scoreId && !users[comment.user_id].suspended)
          .map((comment) => ({
            ...comment,
            ...users[comment.user_id],
            like_count: commentLikes.filter((like) => like.comment_id === comment.comment_id).length,
            liked: commentLikes.some((like) => like.comment_id === comment.comment_id && like.user_id === viewerId),
          })),
      };
    }
    if (sql === feedQueries.insertComment) {
      const saved = {
        comment_id: nextComment,
        score_id: Number(params[0]),
        user_id: Number(params[1]),
        body: params[2],
        image_url: params[3] || null,
        created_at: '2026-11-18T12:00:00.000Z',
      };
      nextComment += 1;
      comments.push(saved);
      return { rows: [saved] };
    }
    if (sql === feedQueries.findUser) {
      const user = users[Number(params[0])];
      return { rows: user ? [user] : [] };
    }
    if (sql === feedQueries.findComment) {
      const comment = comments.find((row) => row.comment_id === Number(params[0]));
      if (!comment) return { rows: [] };
      return { rows: [{ ...comment, suspended: users[comment.user_id].suspended }] };
    }
    if (sql === feedQueries.insertCommentLike) {
      const row = { comment_id: Number(params[0]), user_id: Number(params[1]) };
      const exists = commentLikes.some((like) => like.comment_id === row.comment_id && like.user_id === row.user_id);
      if (!exists) commentLikes.push(row);
      return { rows: exists ? [] : [row] };
    }
    if (sql === feedQueries.deleteCommentLike) {
      const [commentId, userId] = params.map(Number);
      commentLikes = commentLikes.filter((like) => !(like.comment_id === commentId && like.user_id === userId));
      return { rows: [] };
    }
    if (sql === feedQueries.countCommentLikes) {
      const [commentId, userId] = params.map(Number);
      return {
        rows: [{
          like_count: commentLikes.filter((like) => like.comment_id === commentId).length,
          liked: commentLikes.some((like) => like.comment_id === commentId && like.user_id === userId),
        }],
      };
    }
    if (sql === feedQueries.insertCommentReport) {
      const row = {
        report_id: reports.length + 1,
        comment_id: Number(params[0]),
        reporter_id: Number(params[1]),
        reason_code: params[2],
        details: params[3],
      };
      const exists = reports.some((item) => item.comment_id === row.comment_id && item.reporter_id === row.reporter_id);
      if (!exists) reports.push(row);
      return { rows: exists ? [] : [row] };
    }
    if (sql === userQueries.findById) {
      const user = users[Number(params[0])];
      return { rows: user ? [user] : [] };
    }
    if (sql === userQueries.listAdminIds) {
      return { rows: [{ user_id: 4 }] };
    }
    if (sql === feedQueries.deleteComment) {
      const [commentId, userId] = params.map(Number);
      comments = comments.filter((row) => !(row.comment_id === commentId && row.user_id === userId));
      return { rows: [] };
    }
    if (sql === feedQueries.listPlayedSlugs) {
      const userId = Number(params[0]);
      const slugs = [...new Set(scores.filter((row) => row.user_id === userId).map((row) => row.slug))];
      return { rows: slugs.map((slug) => ({ slug })) };
    }
    if (sql === scoreQueries.setScoreCaption) {
      const score = scores.find((row) => row.score_id === Number(params[0]) && row.user_id === Number(params[1]));
      if (!score) return { rows: [] };
      score.caption = params[2];
      return { rows: [{ caption: params[2] }] };
    }
    if (sql === scoreQueries.setScoreImage) {
      const score = scores.find((row) => row.score_id === Number(params[0]) && row.user_id === Number(params[1]));
      if (!score) return { rows: [] };
      score.image_url = params[2];
      return { rows: [{ image_url: params[2] }] };
    }
    throw new Error(`unexpected sql: ${String(sql).slice(0, 40)}`);
  });
};

describe('feed service', () => {
  beforeEach(() => {
    isDbHealthy.mockReturnValue(true);
    scores = [
      {
        score_id: 1,
        user_id: 4,
        puzzle_number: 74,
        snippet: '🐟',
        score: 355,
        guesses: null,
        solved: true,
        played_on: '2026-11-18',
        image_url: null,
        created_at: '2026-11-18T12:00:00.000Z',
        slug: 'krillion',
        rank_basis: 'score',
        guess_cap: null,
      },
      {
        score_id: 2,
        user_id: 8,
        puzzle_number: 74,
        snippet: '',
        score: 200,
        guesses: null,
        solved: true,
        played_on: '2026-11-18',
        image_url: null,
        created_at: '2026-11-18T11:00:00.000Z',
        slug: 'krillion',
        rank_basis: 'score',
        guess_cap: null,
      },
    ];
    likes = [];
    commentLikes = [];
    reports = [];
    comments = [];
    nextComment = 1;
    scoreMentions = [];
    blocks = [];
    feedScope = 'everyone';
    users[4].suspended = false;
    users[8].suspended = false;
    pushService.notifyLike.mockClear();
    pushService.notifyCommentLike.mockClear();
    pushService.notifyComment.mockClear();
    pushService.notifyAdminRequest.mockClear();
    pushService.notifyMention.mockClear();
    install();
  });

  test('limits the feed to the reader when friends is saved', async () => {
    feedScope = 'friends';
    const feed = await feedService.list(8);
    expect(feed.scope).toBe('friends');
    expect(feed.posts.map((post) => post.score_id)).toEqual([2]);
  });

  test('lists the site feed when global is requested', async () => {
    feedScope = 'friends';
    const feed = await feedService.list(8, { scope: 'global' });
    expect(feed.scope).toBe('everyone');
    expect(feed.posts.map((post) => post.score_id)).toEqual([1, 2]);
  });

  test('requires a session for friends scope', async () => {
    await expect(feedService.list(null, { scope: 'friends' })).rejects.toMatchObject({
      status: 401,
      message: 'Not authenticated',
    });
  });

  test('returns the viewer score for the same puzzle', async () => {
    const payload = await feedService.get(4, 2);
    expect(payload.viewer_score).toMatchObject({ score_id: 1, score: 355 });
    expect(payload.day_average.score).toBe(277.5);
    const own = await feedService.get(4, 1);
    expect(own.viewer_score).toBeNull();
  });

  test('shows Songless as the point total, with missing lists scored as 20', async () => {
    scores = [{
      score_id: 11,
      user_id: 4,
      puzzle_number: 488,
      snippet: 'Songless',
      score: 0.1,
      guesses: null,
      solved: true,
      category: 'top-hits',
      genres: [{ category: 'top-hits', score: 0.1 }],
      played_on: '2026-12-30',
      image_url: null,
      created_at: '2026-12-30T12:00:00.000Z',
      slug: 'songless',
      rank_basis: 'score',
      guess_cap: null,
    }];
    const feed = await feedService.list(4, { scope: 'global' });
    expect(feed.posts[0]).toMatchObject({ score: 81, songless_total: true });

    const payload = await feedService.get(4, 11);
    expect(payload.post).toMatchObject({ score: 81, songless_total: true });
    expect(payload.day_average).toMatchObject({ score: 81, songless_total: true });
  });

  test('hides posts both ways and refuses a comment after a block', async () => {
    blocks = [{ blocker_id: 4, blocked_id: 8 }];
    const ada = await feedService.list(4);
    const bea = await feedService.list(8);
    expect(ada.posts.map((post) => post.score_id)).toEqual([1]);
    expect(bea.posts.map((post) => post.score_id)).toEqual([2]);
    await expect(feedService.get(8, 1)).rejects.toMatchObject({ status: 404, message: 'Score not found' });
    await expect(feedService.addComment(8, 1, 'nope')).rejects.toMatchObject({
      status: 403,
      message: 'You cannot comment on this post',
    });
    await expect(feedService.comments(1, 8)).rejects.toMatchObject({ status: 404, message: 'Score not found' });
  });

  test('lists scores for a signed-in reader', async () => {
    const feed = await feedService.list(8);
    expect(feed.posts.map((post) => post.score_id)).toEqual([1, 2]);
    expect(feed.posts[0].user.handle).toBe('ada');
    expect(feed.posts[0].game.name).toBe('Krillion');
    expect(feed.posts[0].liked).toBe(false);
    expect(feed.posts[0].created_at).toBe('2026-11-18T12:00:00.000Z');
  });

  test('likes, repeats, and unlikes a score', async () => {
    const liked = await feedService.setLike(8, 1, true);
    expect(liked).toEqual({ liked: true, like_count: 1 });
    expect(pushService.notifyLike).toHaveBeenCalledWith({
      authorId: 4,
      scoreId: 1,
      actor: users[8],
      gameName: 'Krillion',
      puzzleNumber: 74,
    });
    const again = await feedService.setLike(8, 1, true);
    expect(again.like_count).toBe(1);
    expect(pushService.notifyLike).toHaveBeenCalledTimes(1);
    const cleared = await feedService.setLike(8, 1, false);
    expect(cleared).toEqual({ liked: false, like_count: 0 });
    expect(pushService.notifyLike).toHaveBeenCalledTimes(1);
  });

  test('does not notify the author of their own like', async () => {
    await feedService.setLike(4, 1, true);
    expect(pushService.notifyLike).not.toHaveBeenCalled();
  });

  test('keeps the like when the push fails', async () => {
    pushService.notifyLike.mockRejectedValueOnce(new Error('offline'));
    const liked = await feedService.setLike(8, 1, true);
    expect(liked).toEqual({ liked: true, like_count: 1 });
  });

  test('hides a missing or suspended score', async () => {
    users[4].suspended = true;
    await expect(feedService.setLike(8, 1, true)).rejects.toMatchObject({ status: 404, message: 'Score not found' });
    await expect(feedService.setLike(8, 99, true)).rejects.toMatchObject({ status: 404 });
    const feed = await feedService.list(8);
    expect(feed.posts.map((post) => post.user_id || post.user.user_id)).toEqual([8]);
  });

  test('adds a comment and lets only the author delete it', async () => {
    await expect(feedService.addComment(8, 1, '   ')).rejects.toMatchObject({ status: 400, message: 'Comment is required' });
    await expect(feedService.addComment(8, 1, 'x'.repeat(501))).rejects.toMatchObject({ status: 400, message: 'Comment is too long' });
    const saved = await feedService.addComment(8, 1, '  sharp  ');
    expect(saved.comment.body).toBe('sharp');
    const pictured = await feedService.addComment(8, 1, '', '/uploads/desk.png');
    expect(pictured.comment.image_url).toBe('/uploads/desk.png');
    expect(pictured.comment.body).toBe('');
    expect(saved.comment.user.handle).toBe('bea');
    expect(pushService.notifyComment).toHaveBeenCalledTimes(2);
    expect(pushService.notifyComment).toHaveBeenCalledWith({
      authorId: 4,
      scoreId: 1,
      actor: users[8],
      gameName: 'Krillion',
      puzzleNumber: 74,
    });
    const listed = await feedService.comments(1);
    expect(listed.comments).toHaveLength(2);
    await expect(feedService.removeComment(4, saved.comment.comment_id)).rejects.toMatchObject({
      status: 403,
      message: 'Not your comment',
    });
    await expect(feedService.removeComment(8, 99)).rejects.toMatchObject({ status: 404, message: 'Comment not found' });
    await expect(feedService.removeComment(8, saved.comment.comment_id)).resolves.toEqual({ ok: true });
    await expect(feedService.removeComment(8, pictured.comment.comment_id)).resolves.toEqual({ ok: true });
    expect((await feedService.comments(1)).comments).toHaveLength(0);
  });

  test('likes a comment and flags it once', async () => {
    const saved = await feedService.addComment(8, 1, 'sharp');
    const liked = await feedService.setCommentLike(4, saved.comment.comment_id, true);
    expect(liked).toEqual({ liked: true, like_count: 1 });
    expect(pushService.notifyCommentLike).toHaveBeenCalledWith(expect.objectContaining({
      authorId: 8,
      scoreId: 1,
    }));
    const again = await feedService.setCommentLike(4, saved.comment.comment_id, true);
    expect(again.like_count).toBe(1);
    expect(pushService.notifyCommentLike).toHaveBeenCalledTimes(1);
    const listed = await feedService.comments(1, 4);
    expect(listed.comments[0]).toMatchObject({ liked: true, like_count: 1, user: { portrait_url: null } });
    await expect(feedService.reportComment(4, saved.comment.comment_id, 'nope')).rejects.toMatchObject({
      status: 400,
      message: 'Choose a reason',
    });
    await expect(feedService.reportComment(4, saved.comment.comment_id, 'other', 'short')).rejects.toMatchObject({
      status: 400,
      message: 'Add a short note',
    });
    const flagged = await feedService.reportComment(4, saved.comment.comment_id, 'harassment_bullying', '');
    expect(flagged).toEqual({ success: true, alreadyReported: false });
    const repeat = await feedService.reportComment(4, saved.comment.comment_id, 'harassment_bullying', '');
    expect(repeat.alreadyReported).toBe(true);
    expect(pushService.notifyAdminRequest).toHaveBeenCalledTimes(1);
  });

  test('does not notify the author of their own comment', async () => {
    const own = await feedService.addComment(4, 1, 'mine');
    expect(own.comment.user.handle).toBe('ada');
    expect(pushService.notifyComment).not.toHaveBeenCalled();
  });

  test('notifies an accepted friend who is mentioned', async () => {
    const base = query.getMockImplementation();
    query.mockImplementation(async (sql, params) => {
      if (sql === feedQueries.findFriendsByHandles) {
        return { rows: [users[4]] };
      }
      return base(sql, params);
    });
    const saved = await feedService.addComment(8, 1, 'hey @ada');
    expect(saved.comment.body).toBe('hey @ada');
    expect(pushService.notifyMention).toHaveBeenCalledWith(expect.objectContaining({
      userId: 4,
      scoreId: 1,
    }));
    expect(pushService.notifyComment).not.toHaveBeenCalled();
  });

  test('notifies a friend tagged in a caption once', async () => {
    const base = query.getMockImplementation();
    query.mockImplementation(async (sql, params) => {
      if (sql === feedQueries.findFriendsByHandles) {
        const handles = params[1] || [];
        return { rows: handles.includes('bea') ? [users[8]] : [] };
      }
      return base(sql, params);
    });
    await feedService.setCaption(4, 1, 'nice @bea');
    expect(pushService.notifyMention).toHaveBeenCalledTimes(1);
    expect(pushService.notifyMention).toHaveBeenCalledWith(expect.objectContaining({
      userId: 8,
      scoreId: 1,
    }));
    pushService.notifyMention.mockClear();
    await feedService.setCaption(4, 1, 'nice @bea still');
    expect(pushService.notifyMention).not.toHaveBeenCalled();
    await feedService.setCaption(4, 1, 'cleared');
    expect(scoreMentions.filter((row) => row.score_id === 1)).toEqual([]);
  });

  test('keeps the comment when the push fails', async () => {
    pushService.notifyComment.mockRejectedValueOnce(new Error('offline'));
    const saved = await feedService.addComment(8, 1, 'still here');
    expect(saved.comment.body).toBe('still here');
  });

  test('lets the owner attach a picture from an upload', async () => {
    await expect(feedService.setImage(8, 1, '/uploads/bea.png')).rejects.toMatchObject({
      status: 403,
      message: 'Not your score',
    });
    const saved = await feedService.setImage(4, 1, 'https://storage.googleapis.com/thedailyscore-528401-uploads/uploads/desk.png');
    expect(saved.image_url).toContain('/uploads/desk.png');
    const cleared = await feedService.setImage(4, 1, null);
    expect(cleared.image_url).toBeNull();
    await expect(feedService.setCaption(8, 1, 'sharp')).rejects.toMatchObject({ status: 403, message: 'Not your score' });
    const captioned = await feedService.setCaption(4, 1, '  sharp  ');
    expect(captioned.caption).toBe('sharp');
    expect(scores.find((row) => row.score_id === 1).caption).toBe('sharp');
    const blank = await feedService.setCaption(4, 1, '   ');
    expect(blank.caption).toBe('');
    await expect(feedService.setCaption(4, 1, 'x'.repeat(281))).rejects.toMatchObject({ status: 400, message: 'Caption is too long' });
    const feed = await feedService.list(4);
    expect(feed.played).toEqual(['krillion']);
    await expect(feedService.setImage(4, 1, 'https://evil.example/a.png')).rejects.toMatchObject({
      status: 400,
      message: 'Picture is not valid',
    });
  });

  test('refuses the feed when the database is down', async () => {
    isDbHealthy.mockReturnValue(false);
    await expect(feedService.list(4)).rejects.toMatchObject({ status: 503 });
  });
});
