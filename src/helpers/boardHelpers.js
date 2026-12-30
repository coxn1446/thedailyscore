import { clientTimezone } from './identity';
import { apiJson as request } from './sessionClient';

export const fetchBoard = ({ game, scope, from, to, tz, hints, category, offset } = {}) => {
  const params = new URLSearchParams();
  if (game) params.set('game', game);
  if (scope === 'friends') params.set('scope', 'friends');
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (hints === 'used' || hints === 'none') params.set('hints', hints);
  if (category) params.set('category', category);
  if (Number(offset) > 0) params.set('offset', String(Number(offset)));
  params.set('tz', tz || clientTimezone());
  const text = params.toString();
  return request(`/api/board${text ? `?${text}` : ''}`);
};

export const fetchBoardGlance = ({ tz } = {}) => {
  const params = new URLSearchParams();
  params.set('tz', tz || clientTimezone());
  return request(`/api/board/glance?${params.toString()}`);
};

export const groupByRank = (entries) => {
  const groups = [];
  for (const entry of entries || []) {
    const last = groups[groups.length - 1];
    if (last && Number(last.rank) === Number(entry?.rank)) last.players.push(entry);
    else groups.push({ rank: entry?.rank, players: [entry] });
  }
  return groups;
};
