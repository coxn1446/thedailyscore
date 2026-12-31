const { Router } = require('express');
const pushService = require('../services/pushService');
const trophyService = require('../services/trophyService');
const productUpdateService = require('../services/productUpdateService');
const newsService = require('../services/newsService');

const cronAuthorized = (req) => {
  const expected = typeof process.env.CRON_SECRET === 'string' ? process.env.CRON_SECRET.trim() : '';
  if (!expected) {
    return process.env.NODE_ENV === 'development';
  }
  const header = req.get?.('x-cron-secret') || req.headers?.['x-cron-secret'] || '';
  const bearer = (req.get?.('authorization') || req.headers?.authorization || '').replace(
    /^Bearer\s+/i,
    ''
  );
  return header === expected || bearer === expected;
};

module.exports = () => {
  const router = Router();

  router.post('/reminders', async (req, res, next) => {
    if (!cronAuthorized(req)) {
      return res.status(401).json({ error: 'Not authorized' });
    }
    try {
      const result = await pushService.sendReminders();
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/trophies/week', async (req, res, next) => {
    if (!cronAuthorized(req)) {
      return res.status(401).json({ error: 'Not authorized' });
    }
    try {
      const result = await trophyService.backfillWeekStreak();
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/trophies/backfill', async (req, res, next) => {
    if (!cronAuthorized(req)) {
      return res.status(401).json({ error: 'Not authorized' });
    }
    try {
      const keep = req.body?.keep === true || req.query?.keep === '1';
      const result = await trophyService.backfillHistorical({ clear: !keep });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/product-update', async (req, res, next) => {
    if (!cronAuthorized(req)) {
      return res.status(401).json({ error: 'Not authorized' });
    }
    try {
      const git_to = await productUpdateService.latestSha();
      return res.json({ git_to });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/product-update', async (req, res, next) => {
    if (!cronAuthorized(req)) {
      return res.status(401).json({ error: 'Not authorized' });
    }
    try {
      const story = await productUpdateService.fileUpdate(req.body || {});
      await newsService.refreshGlobalTopNotice();
      return res.status(201).json({ story });
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
