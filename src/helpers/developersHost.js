const DEVELOPERS_HOSTS = new Set([
  'developers.thedailyscore.site',
  'developers.localhost',
]);

export const isDevelopersHost = (hostname = typeof window === 'undefined' ? '' : window.location.hostname) =>
  DEVELOPERS_HOSTS.has(String(hostname || '').trim().toLowerCase());

export const developersSiteUrl = () => {
  if (typeof window === 'undefined') return 'https://developers.thedailyscore.site';
  const { protocol, hostname, port } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === 'developers.localhost') {
    return `${protocol}//developers.localhost:3001`;
  }
  return 'https://developers.thedailyscore.site';
};

export const GITHUB_REPO_URL = 'https://github.com/coxn1446/thedailyscore';

export const developersLocation = {
  assign(url) {
    window.location.assign(url);
  },
  replace(url) {
    window.location.replace(url);
  },
};
