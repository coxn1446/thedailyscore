import { sendBeacon } from './beacon';
import { apiJson as request } from './sessionClient';
import { fetchFeed } from './feedHelpers';
import { fetchBoard, fetchBoardGlance } from './boardHelpers';
import { AUTH_USER_KEY, cacheGet } from '../utils/sessionCache';
import { visitEach, visitEpoch, visitPatch, visitRead, visitWrite } from '../utils/visitCache';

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

const hideId = (row, userId) => Number(row?.user_id) !== Number(userId);

const hideLeaders = (leaders, userId) => {
  if (!leaders || typeof leaders !== 'object') return leaders;
  const next = {};
  Object.keys(leaders).forEach((period) => {
    next[period] = Array.isArray(leaders[period])
      ? leaders[period].filter((row) => hideId(row, userId))
      : leaders[period];
  });
  return next;
};

const hideScope = (scope, userId) => {
  if (!scope || typeof scope !== 'object') return scope;
  return { ...scope, leaders: hideLeaders(scope.leaders, userId) };
};

export const hideBlockedFromVisit = (readerId, blockedId) => {
  if (!readerId || !blockedId) return null;
  const previous = {
    feed: visitRead(readerId, 'feed'),
    glance: visitRead(readerId, 'glance'),
    boards: [],
  };
  visitPatch(readerId, 'feed', '', (feed) => ({
    ...feed,
    posts: (feed.posts || []).filter((post) => hideId(post.user, blockedId) && hideId(post, blockedId)),
  }));
  visitPatch(readerId, 'glance', '', (glance) => ({
    ...glance,
    rows: (glance.rows || []).map((row) => ({
      ...row,
      leaders: hideLeaders(row.leaders, blockedId),
      global: hideScope(row.global, blockedId),
      friends: hideScope(row.friends, blockedId),
    })),
  }));
  visitEach(readerId, 'board', (extra, payload) => {
    previous.boards.push([extra, payload]);
    visitWrite(readerId, 'board', extra, {
      ...payload,
      board: payload.board ? {
        ...payload.board,
        daily_entries: (payload.board.daily_entries || []).filter((row) => hideId(row, blockedId)),
        entries: (payload.board.entries || []).filter((row) => hideId(row, blockedId)),
      } : payload.board,
    });
  });
  return previous;
};

export const restoreSocialVisit = (readerId, previous) => {
  if (!readerId || !previous) return;
  if (previous.feed) visitWrite(readerId, 'feed', '', previous.feed);
  if (previous.glance) visitWrite(readerId, 'glance', '', previous.glance);
  (previous.boards || []).forEach(([extra, payload]) => {
    visitWrite(readerId, 'board', extra, payload);
  });
};

const refreshSocialVisit = () => {
  const readerId = cacheGet(AUTH_USER_KEY)?.user_id;
  if (!readerId) return;
  const started = visitEpoch();
  const keep = () => visitEpoch() === started;
  fetchFeed()
    .then((data) => {
      if (keep() && data) visitWrite(readerId, 'feed', '', data);
    })
    .catch(() => {});
  fetchBoardGlance()
    .then((data) => {
      if (keep() && data) visitWrite(readerId, 'glance', '', data);
    })
    .catch(() => {});
  visitEach(readerId, 'board', (extra) => {
    const [game, scope, period, from, to, hints, category] = String(extra).split('|');
    if (!game) return;
    fetchBoard({
      game,
      scope,
      from: period === 'custom' ? from : '',
      to: period === 'custom' ? (to || from) : '',
      hints,
      category,
    })
      .then((data) => {
        if (keep() && data) visitWrite(readerId, 'board', extra, data);
      })
      .catch(() => {});
  });
};

export const notifyFriendsChanged = () => {
  window.dispatchEvent(new Event(FRIENDS_EVENT));
  refreshSocialVisit();
};
