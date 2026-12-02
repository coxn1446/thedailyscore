jest.mock('../../server/services/uploadService', () => ({
  uploadBuffer: jest.fn(async () => ({ media_url: '/uploads/comment.gif', mimetype: 'image/gif' })),
}));

const uploadService = require('../../server/services/uploadService');
const gifService = require('../../server/services/gifService');

describe('gifService', () => {
  const originalFetch = global.fetch;
  const originalKey = process.env.GIPHY_API_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.GIPHY_API_KEY = 'test-key';
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env.GIPHY_API_KEY = originalKey;
  });

  test('searches Giphy and returns preview urls', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{
          id: '1',
          title: 'Goal',
          images: {
            fixed_width_small: { url: 'https://media.giphy.com/media/1/small.gif' },
            downsized: { url: 'https://media.giphy.com/media/1/down.gif' },
          },
        }],
      }),
    });
    await expect(gifService.search('goal')).resolves.toEqual({
      gifs: [{
        id: '1',
        title: 'Goal',
        preview_url: 'https://media.giphy.com/media/1/small.gif',
        url: 'https://media.giphy.com/media/1/down.gif',
      }],
    });
  });

  test('imports an allowed GIF into uploads', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      headers: { get: () => 'image/gif' },
      arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer,
    });
    await expect(gifService.importRemote('https://media.giphy.com/media/1/down.gif')).resolves.toEqual({
      media_url: '/uploads/comment.gif',
      mimetype: 'image/gif',
    });
    expect(uploadService.uploadBuffer).toHaveBeenCalled();
  });

  test('rejects a non-Giphy url', async () => {
    await expect(gifService.importRemote('https://example.com/a.gif')).rejects.toMatchObject({
      status: 400,
      message: 'GIF is not valid',
    });
  });
});
