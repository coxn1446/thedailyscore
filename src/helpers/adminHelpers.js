import { apiJson } from './sessionClient';

const request = (url, options = {}) => apiJson(url, options);

const hiddenQuery = (hidden) => (hidden ? '?hidden=1' : '');

export const fetchGameRequests = (hidden = false) => request(`/api/admin/requests${hiddenQuery(hidden)}`);

export const fetchFeatureRequests = (hidden = false) => request(`/api/admin/features${hiddenQuery(hidden)}`);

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

export const setCommentReportHidden = (id, hidden) => request(`/api/admin/comment-reports/${id}/hidden`, {
  method: 'POST',
  body: JSON.stringify({ hidden }),
});

export const setBugHidden = (id, hidden) => request(`/api/admin/bugs/${id}/hidden`, {
  method: 'POST',
  body: JSON.stringify({ hidden }),
});

export const fetchUnseenRequests = () => request('/api/admin/requests/unseen');

export const markRequestsSeen = () =>
  request('/api/admin/requests/seen', { method: 'POST' });

export const ADMIN_EVENT = 'ds:admin';

export const notifyAdminSeen = () => {
  window.dispatchEvent(new Event(ADMIN_EVENT));
};
