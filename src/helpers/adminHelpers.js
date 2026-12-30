import { apiJson } from './sessionClient';

const request = (url, options = {}) => apiJson(url, options);

const hiddenQuery = (hidden) => (hidden ? '?hidden=1' : '');

export const fetchGameRequests = (hidden = false) => request(`/api/admin/requests${hiddenQuery(hidden)}`);

export const fetchFeatureRequests = (hidden = false) => request(`/api/admin/features${hiddenQuery(hidden)}`);

export const fetchSupportRequests = (hidden = false) => request(`/api/admin/support${hiddenQuery(hidden)}`);

export const fetchBugReports = (hidden = false) => request(`/api/admin/bugs${hiddenQuery(hidden)}`);

export const fetchCommentReports = (hidden = false) => request(`/api/admin/comment-reports${hiddenQuery(hidden)}`);

export const setGameRequestHidden = (id, hidden) => request(`/api/admin/requests/${id}/hidden`, {
  method: 'POST',
  body: JSON.stringify({ hidden }),
});

export const setFeatureHidden = (id, hidden) => request(`/api/admin/features/${id}/hidden`, {
  method: 'POST',
  body: JSON.stringify({ hidden }),
});

export const setSupportHidden = (id, hidden) => request(`/api/admin/support/${id}/hidden`, {
  method: 'POST',
  body: JSON.stringify({ hidden }),
});

export const setCommentReportHidden = (id, hidden) => request(`/api/admin/comment-reports/${id}/hidden`, {
  method: 'POST',
  body: JSON.stringify({ hidden }),
});

export const setBugHidden = (id, hidden) => request(`/api/admin/bugs/${id}/hidden`, {
  method: 'POST',
  body: JSON.stringify({ hidden }),
});

export const replyGameRequest = (id, body) => request(`/api/admin/requests/${id}/reply`, {
  method: 'POST',
  body: JSON.stringify({ body }),
});

export const replyFeatureRequest = (id, body) => request(`/api/admin/features/${id}/reply`, {
  method: 'POST',
  body: JSON.stringify({ body }),
});

export const replySupportRequest = (id, body) => request(`/api/admin/support/${id}/messages`, {
  method: 'POST',
  body: JSON.stringify({ body }),
});

export const replyBugReport = (id, body) => request(`/api/admin/bugs/${id}/reply`, {
  method: 'POST',
  body: JSON.stringify({ body }),
});

export const fetchOauthClients = () => request('/api/admin/oauth-clients');

export const approveOauthClient = (clientId, gameSlug) => request(`/api/admin/oauth-clients/${encodeURIComponent(clientId)}/approve`, {
  method: 'POST',
  body: JSON.stringify({ game_slug: gameSlug }),
});

export const rejectOauthClient = (clientId, reviewNote) => request(`/api/admin/oauth-clients/${encodeURIComponent(clientId)}/reject`, {
  method: 'POST',
  body: JSON.stringify({ review_note: reviewNote }),
});

export const fetchUnseenRequests = () => request('/api/admin/requests/unseen');

export const markRequestsSeen = () =>
  request('/api/admin/requests/seen', { method: 'POST' });

export const ADMIN_EVENT = 'ds:admin';

export const notifyAdminSeen = () => {
  window.dispatchEvent(new Event(ADMIN_EVENT));
};
