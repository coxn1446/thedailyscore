const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const requireAuth = require('../middleware/requireAuth');
const requirePartnerAuth = require('../middleware/requirePartnerAuth');
const oauthService = require('../services/oauthService');

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production' || env === 'qa';

const tightLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 30 : 300,
  standardHeaders: true,
  legacyHeaders: false,
});

const authorizeQuery = (req) => ({
  response_type: req.query.response_type,
  client_id: req.query.client_id,
  redirect_uri: req.query.redirect_uri,
  scope: req.query.scope,
  state: req.query.state,
  code_challenge: req.query.code_challenge,
  code_challenge_method: req.query.code_challenge_method,
});

module.exports = () => {
  const router = Router();

  router.get('/authorize', async (req, res, next) => {
    try {
      const user = req.isAuthenticated && req.isAuthenticated() ? req.user : null;
      const view = await oauthService.authorizeView(authorizeQuery(req), user, req.session);
      if (!view.ok) {
        return res.status(400).json({
          error: view.message,
          oauth_error: view.error,
          redirect: view.redirect || null,
          stay: view.stay === true,
        });
      }
      return res.json(view);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/consent', tightLimit, async (req, res, next) => {
    if (!req.isAuthenticated || !req.isAuthenticated()) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    try {
      const result = await oauthService.decideConsent({
        user: req.user,
        session: req.session,
        body: req.body || {},
      });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/token', tightLimit, async (req, res, next) => {
    try {
      const payload = await oauthService.exchangeCode(req.body || {});
      return res.json(payload);
    } catch (err) {
      if (err.status === 400) return res.status(400).json({ error: err.message });
      return next(err);
    }
  });

  router.post('/revoke', tightLimit, async (req, res, next) => {
    try {
      const payload = await oauthService.revokePresentedToken(req.body || {});
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/profile', requirePartnerAuth('profile:read'), async (req, res, next) => {
    try {
      const payload = await oauthService.partnerProfile(req.partner);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/scores', tightLimit, requirePartnerAuth('scores:write'), async (req, res, next) => {
    try {
      const payload = await oauthService.partnerPost(req.partner, req.body?.paste, req.get('origin'));
      return res.status(201).json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/grants', requireAuth, async (req, res, next) => {
    try {
      const payload = await oauthService.listGrants(req.user.user_id);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/grants/:clientId', requireAuth, async (req, res, next) => {
    try {
      const payload = await oauthService.disconnect(req.user.user_id, req.params.clientId);
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
