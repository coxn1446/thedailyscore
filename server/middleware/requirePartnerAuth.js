const oauthService = require('../services/oauthService');

const bearerOf = (req) => {
  const header = req.headers?.authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
};

module.exports = (scope) => async (req, res, next) => {
  try {
    const token = bearerOf(req);
    if (!token) return res.status(401).json({ error: 'Not authenticated' });
    const row = await oauthService.loadPartnerToken(token, 'access');
    const scopes = String(row.scope || '').split(/\s+/);
    if (scope && !scopes.includes(scope)) {
      return res.status(403).json({ error: 'Insufficient scope' });
    }
    req.partner = row;
    return next();
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Not authenticated' });
  }
};
