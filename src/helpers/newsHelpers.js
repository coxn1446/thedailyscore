import { clientTimezone } from './identity';
import { apiJson as request } from './sessionClient';

export const GAME_NEWS_PANEL = {
  'map-tap': 'bg-game-map-tap text-on-primary',
  krillion: 'bg-game-krillion text-on-primary',
  'size-it-up': 'bg-game-size-it-up text-on-primary',
  wordle: 'bg-game-wordle text-on-primary',
  redactle: 'bg-game-redactle text-on-primary',
  'time-guesser': 'bg-game-time-guesser text-on-primary',
  semantle: 'bg-game-semantle text-on-primary',
  farflung: 'bg-game-farflung text-on-primary',
  eraly: 'bg-game-eraly text-on-primary',
  fermi: 'bg-game-fermi text-on-primary',
  noillirk: 'bg-game-noillirk text-on-primary',
  'world-warp': 'bg-game-world-warp text-on-primary',
  travle: 'bg-game-travle text-on-primary',
  medrare: 'bg-game-medrare text-on-primary',
  blird: 'bg-game-blird text-primary',
  'krillion-nyc': 'bg-game-krillion-nyc text-on-primary',
  songless: 'bg-game-songless text-on-primary',
  'closest-to-the-pin': 'bg-game-closest-to-the-pin text-on-primary',
  scorillion: 'bg-game-scorillion text-on-primary',
  'deep-sleeper': 'bg-game-deep-sleeper text-primary',
  glyph: 'bg-game-glyph text-on-primary',
  globle: 'bg-game-globle text-on-primary',
  flagle: 'bg-game-flagle text-on-primary',
  'paint-swirl': 'bg-game-paint-swirl text-on-primary',
};

export const gameNewsPanel = (slug) => GAME_NEWS_PANEL[slug] || 'bg-primary text-on-primary';

export const newsStoryPanel = (story) => (
  story?.game?.slug ? gameNewsPanel(story.game.slug) : 'bg-primary text-on-primary'
);

export const fetchNews = ({ scope, tz } = {}) => {
  const params = new URLSearchParams();
  if (scope === 'friends') params.set('scope', 'friends');
  else if (scope === 'global' || scope === 'everyone') params.set('scope', 'global');
  params.set('tz', tz || clientTimezone());
  return request(`/api/news?${params.toString()}`);
};
