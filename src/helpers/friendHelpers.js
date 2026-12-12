import { sendBeacon } from './beacon';
import { apiJson as request } from './sessionClient';

export const fetchFriends = () => request('/api/friends');

export const searchFriends = (handle) =>
  request(`/api/friends/search?q=${encodeURIComponent(handle)}`);

const noted = (event, friendshipId, data) => {
  const id = Number(data?.friendship_id || friendshipId);
  sendBeacon({ event, friendship_id: id || undefined });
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
