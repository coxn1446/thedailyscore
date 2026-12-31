import { fetchNews, gameNewsPanel, likeNewsStory, newsCommentHref, newsStoryKicker, newsStoryPanel } from '../helpers/newsHelpers';

describe('newsHelpers', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ top: null, stories: [] }) }));
  });

  test('loads news for the current scope', async () => {
    await fetchNews({ scope: 'friends', tz: 'UTC' });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/news?scope=friends&tz=UTC',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  test('brands a story in that game color', () => {
    expect(gameNewsPanel('krillion')).toContain('border-game-krillion');
    expect(gameNewsPanel('krillion')).toContain('border-4');
    expect(gameNewsPanel('unknown')).toContain('border-primary');
  });

  test('brands a story with no game as The Daily Score', () => {
    expect(newsStoryPanel({ game: null })).toContain('border-primary');
    expect(newsStoryPanel({ game: { slug: 'krillion' } })).toContain('border-game-krillion');
  });

  test('kicks a new game story with New Game Added', () => {
    expect(newsStoryKicker({ kind: 'new_game', game: { name: 'CineNerdle' } })).toBe('New Game Added!');
    expect(newsStoryKicker({ kind: 'week_best', game: { name: 'Eraly' } })).toBe('Eraly');
    expect(newsStoryKicker({ game: null })).toBe('The Daily Score');
  });

  test('opens a score thread on the post and a news thread on the story', () => {
    expect(newsCommentHref({ score_id: 11, id: '11:personal_best' })).toBe('/post/11');
    expect(newsCommentHref({ id: 'tiktok:1' })).toBe('/news/tiktok%3A1');
  });

  test('likes a news story by encoded key', async () => {
    await likeNewsStory('tiktok:1');
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/news/tiktok%3A1/like',
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    );
  });
});
