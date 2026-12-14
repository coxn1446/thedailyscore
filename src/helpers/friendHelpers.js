import { sendBeacon } from './beacon';
import { apiJson as request } from './sessionClient';

export const fetchFriends = () => request('/api/friends');

export const searchFriends = (handle) =>
  request(`/api/friends/search?q=${encodeURIComponent(handle)}`);

const CLICKS = {
  friend_requested: 'Friend Requested',
  friend_accepted: 'Friend Accepted',
};

const noted = (event, friendshipId, data) => {
  const id = Number(data?.friendship_id || friendshipId);
  const element = CLICKS[event];
  sendBeacon(element
    ? { event: 'element_click', element, friendship_id: id || undefined }
    : { event, friendship_id: id || undefined });
  return data;
};

export const requestFriend = (handle) =>
  request('/api/friends', { method: 'POST', body: JSON.stringify({ handle }) })
    .then((data) => noted('friend_requested', null, data));

export const acceptFriend = (friendshipId) =>
  request(`/api/friends/${friendshipId}/accept`, { method: 'POST' })
    .then((data) => noted('friend_accepted', friendshipId, data));

export const declineFriend = (friendshipId) =>
  request(`/api/friends/${friendshipId}/decline`, { method: 'POST' })
    .then((data) => noted('friend_declined', friendshipId, data));

export const removeFriend = (friendshipId) =>
  request(`/api/friends/${friendshipId}`, { method: 'DELETE' })
    .then((data) => noted('friend_removed', friendshipId, data));

export const FRIENDS_EVENT = 'ds:friends';

export const notifyFriendsChanged = () => {
  window.dispatchEvent(new Event(FRIENDS_EVENT));
};
