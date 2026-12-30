const DEVELOPERS_HOSTS = new Set([
  'developers.thedailyscore.site',
  'developers.localhost',
]);

const hostnameOf = (value) => String(value || '').split(':')[0].trim().toLowerCase();

const firstForwarded = (value) => String(value || '').split(',')[0].trim();

const isDevelopersHost = (value) => DEVELOPERS_HOSTS.has(hostnameOf(value));

const requestHostname = (req) => hostnameOf(
  firstForwarded(req?.headers?.['x-forwarded-host']) || req?.hostname || req?.headers?.host
);

const clientUrlForRequest = (req, fallback) => {
  const host = requestHostname(req);
  if (host === 'developers.thedailyscore.site') return 'https://developers.thedailyscore.site';
  if (host === 'developers.localhost') {
    const port = String(req?.headers?.['x-forwarded-port'] || '').trim();
    return port && port !== '80' ? `http://developers.localhost:${port}` : 'http://developers.localhost:3001';
  }
  return fallback;
};

module.exports = {
  DEVELOPERS_HOSTS,
  isDevelopersHost,
  requestHostname,
  clientUrlForRequest,
};
