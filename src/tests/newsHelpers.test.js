import { fetchNews, fetchNewsStory, gameNewsPanel, likeNewsStory, newsCommentHref, newsReleaseNotes, newsStoryKicker, newsStoryPanel, saveNewsReleaseNotes } from '../helpers/newsHelpers';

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
    expect(gameNewsPanel('krillion')).toContain('border ');
    expect(gameNewsPanel('krillion')).not.toContain('border-4');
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

  test('lists release notes from a product update body', () => {
    expect(newsReleaseNotes({ body: 'Ship CineNerdle\n\nKeep headlines to three lines\n' })).toEqual([
      'Ship CineNerdle',
      'Keep headlines to three lines',
    ]);
    expect(newsReleaseNotes({
      body: JSON.stringify([{ type: 'heading', children: [{ text: 'On the desk' }] }]),
    })).toEqual(['On the desk']);
  });

  test('saves release notes by encoded key', async () => {
    await saveNewsReleaseNotes('update:1', 'CineNerdle is on the desk');
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/news/update%3A1/notes',
      expect.objectContaining({
        method: 'PATCH',
        credentials: 'include',
        body: JSON.stringify({ body: 'CineNerdle is on the desk' }),
      })
    );
  });

  test('likes a news story by encoded key', async () => {
    await likeNewsStory('tiktok:1');
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/news/tiktok%3A1/like',
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    );
  });

  test('loads a story when the route key is still encoded', async () => {
    await fetchNewsStory('tiktok%3A1');
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/news/tiktok%3A1',
      expect.objectContaining({ credentials: 'include' })
    );
  });
});
