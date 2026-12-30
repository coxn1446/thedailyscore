const { Router } = require('express');
const requireAuth = require('../middleware/requireAuth');
const developerService = require('../services/developerService');
const developerSupportService = require('../services/developerSupportService');

module.exports = () => {
  const router = Router();

  router.get('/apps', requireAuth, async (req, res, next) => {
    try {
      return res.json(await developerService.listApps(req.user.user_id));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/apps', requireAuth, async (req, res, next) => {
    try {
      return res.status(201).json(await developerService.createApp(req.user.user_id, req.body || {}));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/apps/:clientId', requireAuth, async (req, res, next) => {
    try {
      return res.json(await developerService.getApp(req.user.user_id, req.params.clientId));
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/apps/:clientId', requireAuth, async (req, res, next) => {
    try {
      return res.json(await developerService.updateApp(req.user.user_id, req.params.clientId, req.body || {}));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/apps/:clientId/secret', requireAuth, async (req, res, next) => {
    try {
      return res.json(await developerService.regenerateSecret(req.user.user_id, req.params.clientId));
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/apps/:clientId', requireAuth, async (req, res, next) => {
    try {
      return res.json(await developerService.deleteApp(req.user.user_id, req.params.clientId));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/support', requireAuth, async (req, res, next) => {
    try {
      return res.json(await developerSupportService.listMine(req.user.user_id));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/support', requireAuth, async (req, res, next) => {
    try {
      return res.status(201).json(await developerSupportService.file(req.user.user_id, req.body || {}));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/support/:supportRequestId/messages', requireAuth, async (req, res, next) => {
    try {
      return res.status(201).json(await developerSupportService.addMessage(
        req.user.user_id,
        req.params.supportRequestId,
        req.body || {}
      ));
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
