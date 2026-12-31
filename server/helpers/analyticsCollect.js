const crypto = require('crypto');

const analyticsUrl = () => {
  if (process.env.ANALYTICS_URL) return String(process.env.ANALYTICS_URL).replace(/\/$/, '');
  const env = process.env.NODE_ENV || 'development';
  return env === 'development' ? 'http://127.0.0.1:8095' : '';
};

const serverClientId = (userId) => {
  const hex = crypto.createHash('sha256').update(`ds-analytics-server:${userId}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

const recordPartnerScorePosted = async ({ userId, scoreId, gameSlug, source }) => {
  const url = analyticsUrl();
  if (!url || userId == null || scoreId == null) return;
  try {
    await fetch(`${url}/collect`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: serverClientId(userId),
        event: 'element_click',
        element: 'Score Posted',
        route: '/api/oauth/scores',
        surface: 'partner',
        user_id: Number(userId),
        has_handle: true,
        score_id: Number(scoreId),
        game_slug: gameSlug || undefined,
        source: source || undefined,
      }),
    });
  } catch {
    /* a failed collect does not undo the filed score */
  }
};

module.exports = {
  analyticsUrl,
  serverClientId,
  recordPartnerScorePosted,
};
