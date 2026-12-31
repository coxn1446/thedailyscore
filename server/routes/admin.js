const { Router } = require('express');
const requireAuth = require('../middleware/requireAuth');
const adminService = require('../services/adminService');
const bugService = require('../services/bugService');
const developerService = require('../services/developerService');
const developerSupportService = require('../services/developerSupportService');

const requireAdmin = (req, res, next) => {
  if (req.user?.is_admin !== true) {
    return res.status(403).json({ error: 'Not an admin' });
  }
  return next();
};

module.exports = () => {
  const router = Router();

  router.get('/requests/unseen', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.unseenCount());
    } catch (err) {
      return next(err);
    }
  });

  router.post('/requests/seen', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.markSeen());
    } catch (err) {
      return next(err);
    }
  });

  router.get('/bugs', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await bugService.list({ hidden: req.query?.hidden === '1' }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/bugs/:bugReportId/hidden', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.setHidden('bug', req.params.bugReportId, req.body?.hidden));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/requests', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.listRequests({ hidden: req.query?.hidden === '1' }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/requests/:requestId/hidden', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.setHidden('game', req.params.requestId, req.body?.hidden));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/support', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.listSupport({ hidden: req.query?.hidden === '1' }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/support/:supportRequestId/hidden', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.setHidden('support', req.params.supportRequestId, req.body?.hidden));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/support/:supportRequestId/reply', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.status(201).json(await developerSupportService.addMessage(
        req.user.user_id,
        req.params.supportRequestId,
        req.body,
        { asAdmin: true }
      ));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/support/:supportRequestId/messages', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.status(201).json(await developerSupportService.addMessage(
        req.user.user_id,
        req.params.supportRequestId,
        req.body,
        { asAdmin: true }
      ));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/features', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.listFeatures({ hidden: req.query?.hidden === '1' }));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/comment-reports', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.listCommentReports({ hidden: req.query?.hidden === '1' }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/comment-reports/:reportId/hidden', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.setHidden('comment', req.params.reportId, req.body?.hidden));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/features/:featureRequestId/hidden', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.setHidden('feature', req.params.featureRequestId, req.body?.hidden));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/bugs/:bugReportId/reply', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.replyTo('bug', req.params.bugReportId, req.user.user_id, req.body));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/requests/:requestId/reply', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.replyTo('game', req.params.requestId, req.user.user_id, req.body));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/features/:featureRequestId/reply', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await adminService.replyTo('feature', req.params.featureRequestId, req.user.user_id, req.body));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/oauth-clients', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await developerService.listAdminApps());
    } catch (err) {
      return next(err);
    }
  });

  router.post('/oauth-clients/:clientId/approve', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await developerService.approveApp(req.params.clientId, req.body?.game_slug));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/oauth-clients/:clientId/reject', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      return res.json(await developerService.rejectApp(req.params.clientId, req.body?.review_note));
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
