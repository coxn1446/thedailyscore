import { clientTimezone } from './identity';
import { apiJson as request } from './sessionClient';

export const fetchStreaks = ({ scope, tz } = {}) => {
  const params = new URLSearchParams();
  if (scope === 'friends') params.set('scope', 'friends');
  else if (scope === 'global' || scope === 'everyone') params.set('scope', 'global');
  params.set('tz', tz || clientTimezone());
  return request(`/api/streaks?${params.toString()}`);
};

export const streakLabel = (days) => {
  const count = Number(days);
  if (!Number.isFinite(count) || count < 1) return '';
  return count === 1 ? '1 day' : `${count} days`;
};
