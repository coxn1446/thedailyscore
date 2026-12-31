const { Router } = require('express');
const requireAuth = require('../middleware/requireAuth');
const newsService = require('../services/newsService');
const newsStoryService = require('../services/newsStoryService');

const commentIdOf = (value) => {
  const commentId = Number.parseInt(value, 10);
  if (!Number.isInteger(commentId) || commentId <= 0) {
    const err = new Error('Comment not found');
    err.status = 404;
    throw err;
  }
  return commentId;
};

module.exports = () => {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const viewer = req.isAuthenticated?.() && req.user ? req.user : null;
      if (req.query?.scope === 'friends' && !viewer) {
        return res.status(401).json({ error: 'Not authenticated' });
      }
      const payload = await newsService.list(viewer, req.query || {});
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/comments/:commentId/like', requireAuth, async (req, res, next) => {
    try {
      const payload = await newsStoryService.setCommentLike(
        req.user.user_id,
        commentIdOf(req.params.commentId),
        true
      );
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/comments/:commentId/like', requireAuth, async (req, res, next) => {
    try {
      const payload = await newsStoryService.setCommentLike(
        req.user.user_id,
        commentIdOf(req.params.commentId),
        false
      );
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/comments/:commentId', requireAuth, async (req, res, next) => {
    try {
      const payload = await newsStoryService.removeComment(
        req.user.user_id,
        commentIdOf(req.params.commentId)
      );
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:storyKey', async (req, res, next) => {
    try {
      const viewerId = req.isAuthenticated?.() && req.user ? req.user.user_id : null;
      const payload = await newsStoryService.get(viewerId, req.params.storyKey);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:storyKey/like', requireAuth, async (req, res, next) => {
    try {
      const payload = await newsStoryService.setLike(req.user.user_id, req.params.storyKey, true);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:storyKey/like', requireAuth, async (req, res, next) => {
    try {
      const payload = await newsStoryService.setLike(req.user.user_id, req.params.storyKey, false);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:storyKey/comments', async (req, res, next) => {
    try {
      const viewerId = req.isAuthenticated?.() && req.user ? req.user.user_id : null;
      const payload = await newsStoryService.comments(req.params.storyKey, viewerId);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:storyKey/comments', requireAuth, async (req, res, next) => {
    try {
      const payload = await newsStoryService.addComment(
        req.user.user_id,
        req.params.storyKey,
        req.body?.body
      );
      return res.status(201).json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:storyKey/notes', requireAuth, async (req, res, next) => {
    try {
      const payload = await newsStoryService.updateNotes(
        req.user,
        req.params.storyKey,
        req.body?.body
      );
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
