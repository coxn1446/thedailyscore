jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

const { query } = require('../../server/db');
const productUpdateQueries = require('../../server/queries/productUpdateQueries');
const productUpdateService = require('../../server/services/productUpdateService');

describe('productUpdateService', () => {
  beforeEach(() => {
    query.mockReset();
  });

  test('presents a dated Daily Score Update that opens the story page', () => {
    expect(productUpdateService.presentStory({
      update_id: 1,
      headline: 'Ship CineNerdle',
      body: 'Ship CineNerdle\nKeep headlines to three lines',
      posted_at: '2026-12-31T17:47:00.000Z',
    })).toEqual(expect.objectContaining({
      id: 'update:1',
      kind: 'product_update',
      headline: 'Daily Score Update: December 31, 2026',
      href: '/news/update%3A1',
      body: 'Ship CineNerdle\nKeep headlines to three lines',
      game: null,
    }));
  });

  test('files a story from commit subjects and ignores a client headline', async () => {
    query.mockResolvedValue({
      rows: [{
        update_id: 2,
        headline: 'Daily Score Update: December 31, 2026',
        body: 'Ship CineNerdle',
        git_from: null,
        git_to: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        posted_at: '2026-12-31T18:00:00.000Z',
      }],
    });

    const story = await productUpdateService.fileUpdate({
      headline: 'Ship CineNerdle',
      body: 'Ship CineNerdle',
      git_to: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    });

    expect(query).toHaveBeenCalledWith(
      productUpdateQueries.insertUpdate,
      [expect.stringMatching(/^Daily Score Update: /), 'Ship CineNerdle', null, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']
    );
    expect(story.headline).toBe('Daily Score Update: December 31, 2026');
    expect(story.href).toBe('/news/update%3A2');
  });

  test('loads a filed update by story key', async () => {
    query.mockResolvedValue({
      rows: [{
        update_id: 1,
        body: 'Ship CineNerdle',
        posted_at: '2026-12-31T17:47:00.000Z',
      }],
    });
    await expect(productUpdateService.storyForKey('update:1')).resolves.toEqual(expect.objectContaining({
      id: 'update:1',
      headline: 'Daily Score Update: December 31, 2026',
    }));
    expect(query).toHaveBeenCalledWith(productUpdateQueries.findById, [1]);
  });

  test('saves trimmed release notes for a filed update', async () => {
    query.mockResolvedValue({
      rows: [{
        update_id: 1,
        body: 'CineNerdle is on the desk\nNews cards use a game-color border',
        posted_at: '2026-12-31T17:47:00.000Z',
      }],
    });
    const story = await productUpdateService.updateNotes(
      'update:1',
      '  CineNerdle is on the desk  \n\nNews cards use a game-color border\n'
    );
    expect(query).toHaveBeenCalledWith(productUpdateQueries.updateBody, [
      1,
      'CineNerdle is on the desk\nNews cards use a game-color border',
    ]);
    expect(story.body).toBe('CineNerdle is on the desk\nNews cards use a game-color border');
  });

  test('saves formatted release notes for a filed update', async () => {
    const body = JSON.stringify([
      { type: 'heading', children: [{ text: 'On the desk' }] },
      {
        type: 'bulleted-list',
        children: [{ type: 'list-item', children: [{ text: 'CineNerdle', bold: true }] }],
      },
    ]);
    query.mockResolvedValue({
      rows: [{
        update_id: 1,
        body,
        posted_at: '2026-12-31T17:47:00.000Z',
      }],
    });
    const story = await productUpdateService.updateNotes('update:1', body);
    expect(query).toHaveBeenCalledWith(productUpdateQueries.updateBody, [1, body]);
    expect(story.body).toBe(body);
  });
});
