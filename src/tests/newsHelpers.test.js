import { fetchNews, gameNewsPanel, newsStoryPanel } from '../helpers/newsHelpers';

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
    expect(gameNewsPanel('krillion')).toContain('bg-game-krillion');
    expect(gameNewsPanel('unknown')).toContain('bg-primary');
  });

  test('brands a story with no game as The Daily Score', () => {
    expect(newsStoryPanel({ game: null })).toContain('bg-primary');
    expect(newsStoryPanel({ game: { slug: 'krillion' } })).toContain('bg-game-krillion');
  });
});
