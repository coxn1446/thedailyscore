import { sendBeacon } from './beacon';
import { apiJson, apiUpload } from './sessionClient';

const request = (url, options = {}) => apiJson(url, options);

export const fetchFeed = ({ scope } = {}) => {
  const params = new URLSearchParams();
  if (scope === 'friends') params.set('scope', 'friends');
  else if (scope === 'global' || scope === 'everyone') params.set('scope', 'global');
  const text = params.toString();
  return request(text ? `/api/feed?${text}` : '/api/feed');
};

export const saveFeedScope = (scope) =>
  request('/api/profile', { method: 'PATCH', body: JSON.stringify({ feed_scope: scope }) });

export const fetchPost = (scoreId) => request(`/api/feed/${scoreId}`);

export const likeScore = (scoreId) => request(`/api/feed/${scoreId}/like`, { method: 'POST' }).then((data) => {
  sendBeacon({ event: 'element_click', element: 'Score Liked', score_id: Number(scoreId) });
  return data;
});

export const unlikeScore = (scoreId) => request(`/api/feed/${scoreId}/like`, { method: 'DELETE' }).then((data) => {
  sendBeacon({ event: 'score_unliked', score_id: Number(scoreId) });
  return data;
});

export const fetchComments = (scoreId) => request(`/api/feed/${scoreId}/comments`);

export const postComment = (scoreId, body, imageUrl) =>
  request(`/api/feed/${scoreId}/comments`, {
    method: 'POST',
    body: JSON.stringify(imageUrl ? { body, image_url: imageUrl } : { body }),
  }).then((data) => {
    const commentId = Number(data?.comment?.comment_id);
    sendBeacon({
      event: 'element_click',
      element: 'Comment Posted',
      score_id: Number(scoreId),
      comment_id: commentId || undefined,
    });
    return data;
  });

export const likeComment = (commentId) => request(`/api/feed/comments/${commentId}/like`, { method: 'POST' }).then((data) => {
  sendBeacon({ event: 'element_click', element: 'Comment Liked', comment_id: Number(commentId) });
  return data;
});

export const unlikeComment = (commentId) => request(`/api/feed/comments/${commentId}/like`, { method: 'DELETE' });

export const reportComment = (commentId, reason, details) =>
  request(`/api/feed/comments/${commentId}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason, details }),
  });

export const deleteComment = (commentId) => request(`/api/feed/comments/${commentId}`, { method: 'DELETE' }).then((data) => {
  sendBeacon({ event: 'comment_deleted', comment_id: Number(commentId) });
  return data;
});

export const setScoreCaption = (scoreId, caption) =>
  request(`/api/feed/${scoreId}/caption`, {
    method: 'PATCH',
    body: JSON.stringify({ caption }),
  });

export const setScorePicture = (scoreId, imageUrl) =>
  request(`/api/feed/${scoreId}/image`, {
    method: 'PATCH',
    body: JSON.stringify({ image_url: imageUrl }),
  });

export const uploadPicture = async (file, onProgress) => {
  const body = new FormData();
  body.append('file', file);
  const result = await apiUpload('/api/uploads', body, onProgress);
  if (!result?.ok) throw new Error(result?.data?.error || 'Could not upload picture');
  return result.data?.media?.media_url || '';
};
