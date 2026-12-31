/**
 * Options passed to `passport.authenticate('google', opts)` for the authorization redirect.
 *
 * `prompt: 'select_account'` forces Google’s account chooser on every sign-in so the IdP
 * does not silently reuse the last session account (common in in-app browsers).
 */

const { clientUrlForRequest } = require('./developersHost');

const GOOGLE_CALLBACK_PATH = '/api/auth/google/callback';

const GOOGLE_PASSPORT_AUTHENTICATE_DEFAULTS = Object.freeze({
  scope: ['profile', 'email'],
  prompt: 'select_account',
});

function getGoogleCallbackURL(options = {}) {
  const fallback = options.defaultClientUrl == null ? process.env.DEFAULT_CLIENT_URL : options.defaultClientUrl;
  const raw = options.req ? clientUrlForRequest(options.req, fallback) : fallback;
  const base = String(raw == null ? 'http://localhost:3000' : raw)
    .trim()
    .replace(/\/$/, '');
  return `${base || 'http://localhost:3000'}${GOOGLE_CALLBACK_PATH}`;
}

function buildGoogleAuthenticateOptions(overrides = {}) {
  return {
    ...GOOGLE_PASSPORT_AUTHENTICATE_DEFAULTS,
    ...overrides,
  };
}

module.exports = {
  GOOGLE_CALLBACK_PATH,
  GOOGLE_PASSPORT_AUTHENTICATE_DEFAULTS,
  buildGoogleAuthenticateOptions,
  getGoogleCallbackURL,
};
