jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

jest.mock('../../server/services/feedService', () => ({
  get: jest.fn(),
}));

jest.mock('../../server/services/productUpdateService', () => ({
  storyForKey: jest.fn(),
  updateNotes: jest.fn(),
}));

const { query } = require('../../server/db');
const newsStoryQueries = require('../../server/queries/newsStoryQueries');
const productUpdateService = require('../../server/services/productUpdateService');
const newsStoryService = require('../../server/services/newsStoryService');

describe('newsStoryService', () => {
  beforeEach(() => {
    query.mockReset();
    productUpdateService.storyForKey.mockReset();
  });

  test('opens a product update with its dated headline and release notes', async () => {
    productUpdateService.storyForKey.mockResolvedValue({
      id: 'update:1',
      kind: 'product_update',
      headline: 'Daily Score Update: December 31, 2026',
      href: '/news/update%3A1',
      game: null,
      body: 'Ship CineNerdle\nKeep headlines to three lines',
    });
    query.mockImplementation(async (sql) => {
      if (sql === newsStoryQueries.findStory) {
        return {
          rows: [{
            story_key: 'update:1',
            kind: 'product_update',
            headline: 'Ship CineNerdle and more',
            href: '/',
            score_id: null,
            created_at: '2026-12-31T17:47:00.000Z',
          }],
        };
      }
      if (sql === newsStoryQueries.countLikes) return { rows: [{ like_count: 0, liked: false }] };
      if (sql === newsStoryQueries.listComments) return { rows: [] };
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await newsStoryService.get(null, 'update:1');
    expect(payload.story).toEqual(expect.objectContaining({
      id: 'update:1',
      kind: 'product_update',
      headline: 'Daily Score Update: December 31, 2026',
      href: '/news/update%3A1',
      body: 'Ship CineNerdle\nKeep headlines to three lines',
    }));
  });

  test('lets an admin save release notes and rejects everyone else', async () => {
    await expect(newsStoryService.updateNotes({ user_id: 4, is_admin: false }, 'update:1', 'Nope'))
      .rejects.toMatchObject({ status: 403, message: 'Not an admin' });
    expect(productUpdateService.updateNotes).not.toHaveBeenCalled();

    productUpdateService.updateNotes.mockResolvedValue({
      id: 'update:1',
      kind: 'product_update',
      headline: 'Daily Score Update: December 31, 2026',
      href: '/news/update%3A1',
      game: null,
      body: 'CineNerdle is on the desk',
    });
    productUpdateService.storyForKey.mockResolvedValue({
      id: 'update:1',
      kind: 'product_update',
      headline: 'Daily Score Update: December 31, 2026',
      href: '/news/update%3A1',
      game: null,
      body: 'CineNerdle is on the desk',
    });
    query.mockImplementation(async (sql) => {
      if (sql === newsStoryQueries.upsertStory) {
        return {
          rows: [{
            story_key: 'update:1',
            kind: 'product_update',
            headline: 'Daily Score Update: December 31, 2026',
            href: '/news/update%3A1',
            score_id: null,
            created_at: '2026-12-31T17:47:00.000Z',
          }],
        };
      }
      if (sql === newsStoryQueries.findStory) {
        return {
          rows: [{
            story_key: 'update:1',
            kind: 'product_update',
            headline: 'Daily Score Update: December 31, 2026',
            href: '/news/update%3A1',
            score_id: null,
            created_at: '2026-12-31T17:47:00.000Z',
          }],
        };
      }
      if (sql === newsStoryQueries.countLikes) return { rows: [{ like_count: 0, liked: false }] };
      if (sql === newsStoryQueries.listComments) return { rows: [] };
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });

    const payload = await newsStoryService.updateNotes(
      { user_id: 1, is_admin: true },
      'update:1',
      'CineNerdle is on the desk'
    );
    expect(productUpdateService.updateNotes).toHaveBeenCalledWith('update:1', 'CineNerdle is on the desk');
    expect(payload.story.body).toBe('CineNerdle is on the desk');
  });
});
