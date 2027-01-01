import { clientTimezone } from './identity';
import { apiJson as request } from './sessionClient';
import { releaseNotesPlainLines } from './releaseNotesHelpers';

export const GAME_NEWS_PANEL = {
  'map-tap': 'border-game-map-tap bg-background text-primary',
  krillion: 'border-game-krillion bg-background text-primary',
  'size-it-up': 'border-game-size-it-up bg-background text-primary',
  wordle: 'border-game-wordle bg-background text-primary',
  redactle: 'border-game-redactle bg-background text-primary',
  'time-guesser': 'border-game-time-guesser bg-background text-primary',
  semantle: 'border-game-semantle bg-background text-primary',
  farflung: 'border-game-farflung bg-background text-primary',
  eraly: 'border-game-eraly bg-background text-primary',
  fermi: 'border-game-fermi bg-background text-primary',
  noillirk: 'border-game-noillirk bg-background text-primary',
  'world-warp': 'border-game-world-warp bg-background text-primary',
  travle: 'border-game-travle bg-background text-primary',
  medrare: 'border-game-medrare bg-background text-primary',
  blird: 'border-game-blird bg-background text-primary',
  'krillion-nyc': 'border-game-krillion-nyc bg-background text-primary',
  songless: 'border-game-songless bg-background text-primary',
  'closest-to-the-pin': 'border-game-closest-to-the-pin bg-background text-primary',
  scorillion: 'border-game-scorillion bg-background text-primary',
  'deep-sleeper': 'border-game-deep-sleeper bg-background text-primary',
  glyph: 'border-game-glyph bg-background text-primary',
  globle: 'border-game-globle bg-background text-primary',
  flagle: 'border-game-flagle bg-background text-primary',
  'paint-swirl': 'border-game-paint-swirl bg-background text-primary',
  cinenerdle: 'border-game-cinenerdle bg-background text-primary',
};

export const gameNewsPanel = (slug) => (
  `border ${GAME_NEWS_PANEL[slug] || 'border-primary bg-background text-primary'}`
);

export const newsStoryPanel = (story) => (
  story?.game?.slug ? gameNewsPanel(story.game.slug) : 'border border-primary bg-background text-primary'
);

export const newsStoryKicker = (story) => {
  if (story?.kind === 'new_game') return 'New Game Added!';
  return story?.game?.name || 'The Daily Score';
};

export const newsStoryKickerClass = (story) => (
  story?.kind === 'new_game'
    ? 'font-sans text-kicker uppercase tracking-kicker text-secondary'
    : 'font-sans text-kicker uppercase tracking-kicker'
);

export const fetchNews = ({ scope, tz } = {}) => {
  const params = new URLSearchParams();
  if (scope === 'friends') params.set('scope', 'friends');
  else if (scope === 'global' || scope === 'everyone') params.set('scope', 'global');
  params.set('tz', tz || clientTimezone());
  return request(`/api/news?${params.toString()}`);
};

const decodedStoryKey = (storyKey) => {
  const key = String(storyKey || '');
  try {
    return decodeURIComponent(key);
  } catch {
    return key;
  }
};

const storyPath = (storyKey) => `/api/news/${encodeURIComponent(decodedStoryKey(storyKey))}`;

export const fetchNewsStory = (storyKey) => request(storyPath(storyKey));

export const likeNewsStory = (storyKey) => request(`${storyPath(storyKey)}/like`, { method: 'POST' });

export const unlikeNewsStory = (storyKey) => request(`${storyPath(storyKey)}/like`, { method: 'DELETE' });

export const fetchNewsComments = (storyKey) => request(`${storyPath(storyKey)}/comments`);

export const postNewsComment = (storyKey, body) =>
  request(`${storyPath(storyKey)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });

export const likeNewsComment = (commentId) =>
  request(`/api/news/comments/${commentId}/like`, { method: 'POST' });

export const unlikeNewsComment = (commentId) =>
  request(`/api/news/comments/${commentId}/like`, { method: 'DELETE' });

export const deleteNewsComment = (commentId) =>
  request(`/api/news/comments/${commentId}`, { method: 'DELETE' });

export const newsCommentHref = (story) => {
  if (story?.score_id) return `/post/${story.score_id}`;
  if (story?.id) return `/news/${encodeURIComponent(decodedStoryKey(story.id))}`;
  return '/';
};

export { parseReleaseNotes, releaseNotesHaveText, serializeReleaseNotes } from './releaseNotesHelpers';

export const newsReleaseNotes = (story) => releaseNotesPlainLines(story?.body);

export const saveNewsReleaseNotes = (storyKey, body) =>
  request(`${storyPath(storyKey)}/notes`, {
    method: 'PATCH',
    body: JSON.stringify({ body }),
  });
