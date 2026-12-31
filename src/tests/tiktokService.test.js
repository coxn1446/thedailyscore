jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

jest.mock('../../server/services/newsService', () => ({
  refreshGlobalTopNotice: jest.fn(async () => ({ notified: 0 })),
}));

const { query } = require('../../server/db');
const tiktokQueries = require('../../server/queries/tiktokQueries');
const tiktokService = require('../../server/services/tiktokService');

describe('tiktokService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  test('reads video ids from the public embed page', () => {
    expect(tiktokService.collectIds(`
      <a href="https://www.tiktok.com/@thedailyscore.site/video/7581111111111111111">one</a>
      {"id":"7582222222222222222"}
    `)).toEqual(['7581111111111111111', '7582222222222222222']);
  });

  test('skips TikTok when the cache is fresh', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === tiktokQueries.latestFetch) return { rows: [{ fetched_at: new Date() }] };
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });
    await tiktokService.refreshIfStale();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('stores oEmbed titles for ids found on the embed page', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === tiktokQueries.latestFetch) return { rows: [{ fetched_at: null }] };
      if (sql === tiktokQueries.upsertPost) return { rows: [] };
      throw new Error(`unexpected sql: ${String(sql).slice(0, 48)}`);
    });
    global.fetch = jest.fn(async (url) => {
      const href = String(url);
      if (href.includes('/embed/@thedailyscore.site')) {
        return {
          ok: true,
          text: async () => 'https://www.tiktok.com/@thedailyscore.site/video/7581111111111111111',
        };
      }
      if (href.includes('/oembed')) {
        return {
          ok: true,
          json: async () => ({ title: 'Desk clip', author_url: 'https://www.tiktok.com/@thedailyscore.site' }),
        };
      }
      return { ok: false, text: async () => '', json: async () => null };
    });

    await tiktokService.refreshIfStale();
    expect(query).toHaveBeenCalledWith(
      tiktokQueries.upsertPost,
      expect.arrayContaining([
        '7581111111111111111',
        'https://www.tiktok.com/@thedailyscore.site/video/7581111111111111111',
        'Desk clip',
      ])
    );
  });
});
