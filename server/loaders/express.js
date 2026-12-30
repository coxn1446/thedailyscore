const path = require('path');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const pgSession = require('connect-pg-simple')(session);
const { getPool, isDbHealthy } = require('../db');
const { buildSessionOptions } = require('../utils/sessionOptions');
const { getDevelopmentClientOrigins } = require('../helpers/devClientOrigins');
const oauthService = require('../services/oauthService');

const PARTNER_CORS_PATHS = new Set([
  '/api/oauth/token',
  '/api/oauth/revoke',
  '/api/oauth/profile',
  '/api/oauth/scores',
]);

module.exports = async ({ app }) => {
  const env = process.env.NODE_ENV || 'development';
  const isProd = env === 'production' || env === 'qa';

  app.set('trust proxy', 1);

  const clientOrigin = process.env.DEFAULT_CLIENT_URL || 'http://localhost:3000';
  const siteCors = cors({
    origin: isProd
      ? clientOrigin
      : (origin, callback) => {
        if (!origin || origin === clientOrigin || getDevelopmentClientOrigins().includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
    credentials: true,
  });
  const partnerCors = cors({
    origin: (origin, callback) => {
      oauthService.isAllowedPartnerOrigin(origin).then(
        (allowed) => callback(null, allowed),
        () => callback(null, false)
      );
    },
    credentials: false,
  });
  app.use((req, res, next) => {
    if (PARTNER_CORS_PATHS.has(req.path)) return partnerCors(req, res, next);
    return siteCors(req, res, next);
  });

  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

  app.set(
    'upload',
    multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024 },
    })
  );

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: isProd ? 500 : 5000,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  const sessionOptions = buildSessionOptions({
    secret: process.env.SESSION_SECRET,
    defaultClientUrl: process.env.DEFAULT_CLIENT_URL,
  });

  if (isDbHealthy()) {
    sessionOptions.store = new pgSession({
      pool: getPool(),
      tableName: 'session',
      createTableIfMissing: true,
    });
  } else {
    console.warn('Using in-memory session store (database unavailable).');
  }

  app.use(session(sessionOptions));

  return app;
};
