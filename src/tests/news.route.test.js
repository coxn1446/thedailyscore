jest.mock('../../server/services/newsService', () => ({
  list: jest.fn(),
}));

jest.mock('../../server/services/newsStoryService', () => ({
  get: jest.fn(),
  setLike: jest.fn(),
  comments: jest.fn(),
  addComment: jest.fn(),
  setCommentLike: jest.fn(),
  removeComment: jest.fn(),
  updateNotes: jest.fn(),
}));

const newsService = require('../../server/services/newsService');
const newsStoryService = require('../../server/services/newsStoryService');
const newsRouter = require('../../server/routes/news');

const invoke = (method, url, extra = {}) => {
  const router = newsRouter();
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      body: extra.body,
      query: extra.query || {},
      headers: {},
      isAuthenticated: () => extra.authenticated === true,
      user: extra.user || { user_id: 4, timezone: 'America/New_York' },
    };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ status: this.statusCode || 200, body: payload });
        return this;
      },
    };
    router(req, res, (err) => {
      if (err) resolve({ status: err.status || 500, body: { error: err.message } });
      else resolve({ status: res.statusCode || 200, body: res.body });
    });
  });
};

describe('news routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('reads global news without a session and keeps friends signed in', async () => {
    newsService.list.mockResolvedValue({ scope: 'everyone', today: '2026-12-29', top: null, stories: [] });
    const global = await invoke('GET', '/', { query: { tz: 'America/Chicago' } });
    expect(global.status).toBe(200);
    expect(newsService.list).toHaveBeenCalledWith(null, { tz: 'America/Chicago' });

    const friends = await invoke('GET', '/', { query: { scope: 'friends' } });
    expect(friends.status).toBe(401);
    expect(newsService.list).toHaveBeenCalledTimes(1);
  });

  test('reads a story thread without a session and keeps likes signed in', async () => {
    newsStoryService.get.mockResolvedValue({
      story: { id: 'tiktok:1', headline: 'Today on the desk' },
      comments: [],
    });
    const read = await invoke('GET', '/tiktok%3A1');
    expect(read.status).toBe(200);
    expect(newsStoryService.get).toHaveBeenCalledWith(null, 'tiktok:1');

    const liked = await invoke('POST', '/tiktok%3A1/like');
    expect(liked.status).toBe(401);
    expect(newsStoryService.setLike).not.toHaveBeenCalled();
  });

  test('likes and comments a signed-in story', async () => {
    newsStoryService.setLike.mockResolvedValue({ liked: true, like_count: 1 });
    newsStoryService.addComment.mockResolvedValue({ comment: { comment_id: 9, body: 'sharp' } });
    newsStoryService.comments.mockResolvedValue({ comments: [] });

    const like = await invoke('POST', '/game%3Aglyph/like', { authenticated: true });
    expect(like.status).toBe(200);
    expect(newsStoryService.setLike).toHaveBeenCalledWith(4, 'game:glyph', true);

    const listed = await invoke('GET', '/game%3Aglyph/comments');
    expect(listed.status).toBe(200);
    expect(newsStoryService.comments).toHaveBeenCalledWith('game:glyph', null);

    const posted = await invoke('POST', '/game%3Aglyph/comments', {
      authenticated: true,
      body: { body: 'sharp' },
    });
    expect(posted.status).toBe(201);
    expect(newsStoryService.addComment).toHaveBeenCalledWith(4, 'game:glyph', 'sharp');
  });

  test('likes and deletes a news comment for the signed-in reader', async () => {
    newsStoryService.setCommentLike.mockResolvedValue({ liked: true, like_count: 1 });
    newsStoryService.removeComment.mockResolvedValue({ success: true });

    const guest = await invoke('POST', '/comments/9/like');
    expect(guest.status).toBe(401);

    const liked = await invoke('POST', '/comments/9/like', { authenticated: true });
    expect(liked.status).toBe(200);
    expect(newsStoryService.setCommentLike).toHaveBeenCalledWith(4, 9, true);

    const removed = await invoke('DELETE', '/comments/9', { authenticated: true });
    expect(removed.status).toBe(200);
    expect(newsStoryService.removeComment).toHaveBeenCalledWith(4, 9);
  });

  test('lets an admin save release notes and rejects guests', async () => {
    newsStoryService.updateNotes.mockResolvedValue({
      story: { id: 'update:1', body: 'CineNerdle is on the desk' },
      comments: [],
    });

    const guest = await invoke('PATCH', '/update%3A1/notes', { body: { body: 'CineNerdle is on the desk' } });
    expect(guest.status).toBe(401);
    expect(newsStoryService.updateNotes).not.toHaveBeenCalled();

    const saved = await invoke('PATCH', '/update%3A1/notes', {
      authenticated: true,
      user: { user_id: 1, is_admin: true },
      body: { body: 'CineNerdle is on the desk' },
    });
    expect(saved.status).toBe(200);
    expect(newsStoryService.updateNotes).toHaveBeenCalledWith(
      { user_id: 1, is_admin: true },
      'update:1',
      'CineNerdle is on the desk'
    );
  });
});
