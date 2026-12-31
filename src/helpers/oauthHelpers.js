import { apiJson } from './sessionClient';

const authorizeSearch = (params) => {
  const search = new URLSearchParams();
  for (const key of [
    'response_type',
    'client_id',
    'redirect_uri',
    'scope',
    'state',
    'code_challenge',
    'code_challenge_method',
  ]) {
    const value = params.get(key);
    if (value) search.set(key, value);
  }
  return search.toString();
};

export const fetchAuthorize = async (params) => {
  const res = await fetch(`/api/oauth/authorize?${authorizeSearch(params)}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'This sign-in request is not valid.');
    err.payload = data;
    throw err;
  }
  return data;
};

export const postConsent = (body) =>
  apiJson('/api/oauth/consent', {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const fetchGrants = () => apiJson('/api/oauth/grants');

export const disconnectGrant = (clientId) =>
  apiJson(`/api/oauth/grants/${encodeURIComponent(clientId)}`, { method: 'DELETE' });
