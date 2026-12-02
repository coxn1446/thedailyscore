const { Router } = require('express');
const gifService = require('../services/gifService');

module.exports = () => {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      if (!req.isAuthenticated || !req.isAuthenticated()) {
        return res.status(401).json({ error: 'Not authenticated' });
      }
      const payload = await gifService.search(req.query?.q);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
