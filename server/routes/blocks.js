const { Router } = require('express');
const requireAuth = require('../middleware/requireAuth');
const blockService = require('../services/blockService');

const userIdOf = (value) => {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) ? id : 0;
};

module.exports = () => {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const payload = await blockService.list(req.user.user_id);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:userId', requireAuth, async (req, res, next) => {
    try {
      const payload = await blockService.block(req.user.user_id, userIdOf(req.params.userId));
      return res.status(201).json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:userId', requireAuth, async (req, res, next) => {
    try {
      const payload = await blockService.unblock(req.user.user_id, userIdOf(req.params.userId));
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
