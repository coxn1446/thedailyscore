import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import ScoreFeed, { ScoreCard } from '../components/Home/ScoreFeed';
import { SCORE_POSTED } from '../helpers/scoreHelpers';
import rootReducer from '../store/rootReducer';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('../utils/relativeTime', () => ({
  relativeTime: (value) => (value ? '5m ago' : ''),
}));

const post = {
  score_id: 3,
  puzzle_number: 74,
  snippet: '🐟',
  score: 355,
  guesses: null,
  solved: true,
  created_at: '2026-11-18T12:00:00.000Z',
  image_url: null,
  like_count: 1,
  liked: false,
  comment_count: 0,
  user: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
  game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score', guess_cap: null },
};

const Where = () => {
  const location = useLocation();
  return <div data-testid="where">{`${location.pathname}${location.search}`}</div>;
};

const renderFeed = (user = { user_id: 4, handle: 'ada' }) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user, isAuthenticated: Boolean(user?.user_id), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <Where />
        <ScoreFeed />
      </MemoryRouter>
    </Provider>
  );
};

describe('ScoreFeed', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
    toast.error.mockClear();
    const { Capacitor } = require('@capacitor/core');
    const { Browser } = require('@capacitor/browser');
    Capacitor.isNativePlatform.mockReturnValue(false);
    Capacitor.getPlatform.mockReturnValue('web');
    Browser.open.mockClear();
  });

  test('shows an empty feed', async () => {
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ posts: [] }) });
    renderFeed();
    expect(await screen.findByText('No scores yet.')).toBeInTheDocument();
  });

  test('abbreviates Closest To The Pin and keeps the portrait from shrinking', async () => {
    const pin = {
      ...post,
      game: { slug: 'closest-to-the-pin', name: 'Closest To The Pin', rank_basis: 'score', guess_cap: null },
    };
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ posts: [pin] }) });
    renderFeed();
    expect(await screen.findByText('CTTP')).toBeInTheDocument();
    expect(screen.queryByText('Closest To The Pin')).not.toBeInTheDocument();
    expect(document.querySelector('.portrait')).toHaveClass('shrink-0');
    expect(document.querySelector('.portrait')).toHaveTextContent('B');
  });

  test('uses an emoji display name as the missing portrait', async () => {
    const llama = {
      ...post,
      user: { user_id: 42, handle: 'fmwilson', display_name: '🦙', portrait_url: null },
    };
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ posts: [llama] }) });
    renderFeed();
    expect(await screen.findByText('Krillion')).toBeInTheDocument();
    expect(document.querySelector('.portrait')).toHaveTextContent('🦙');
  });

  test('reloads and puts a newly posted score at the top', async () => {
    const newer = {
      ...post,
      score_id: 9,
      score: 400,
      created_at: '2026-11-19T12:00:00.000Z',
      user: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null },
    };
    let feeds = 0;
    global.fetch.mockImplementation(async (url) => {
      if (String(url) === '/api/feed') {
        feeds += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({ posts: feeds === 1 ? [post] : [newer, post] }),
        };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });

    renderFeed();
    expect(await screen.findByText('355')).toBeInTheDocument();
    window.dispatchEvent(new CustomEvent(SCORE_POSTED, { detail: { slug: 'krillion' } }));
    await waitFor(() => {
      expect(screen.getByText('400')).toBeInTheDocument();
    });
    const marks = screen.getAllByText(/^(355|400)$/);
    expect(marks[0]).toHaveTextContent('400');
    expect(marks[1]).toHaveTextContent('355');
  });

  test('likes a score and leaves a comment', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed') return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
      if (path.endsWith('/like') && options.method === 'POST') {
        return { ok: true, status: 200, json: async () => ({ liked: true, like_count: 2 }) };
      }
      if (path.endsWith('/comments') && options.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            comment: { comment_id: 9, body: 'sharp', user: { user_id: 4, handle: 'ada', display_name: 'Ada' } },
          }),
        };
      }
      if (path.endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (path.endsWith('/comments/9') && options.method === 'DELETE') {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });

    renderFeed();
    expect((await screen.findAllByRole('link', { name: 'Bea' }))[0]).toHaveAttribute('href', '/post/3');
    expect(screen.getByText('355')).toBeInTheDocument();
    expect(screen.getByText('5m ago')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Like 1' }));
    expect(await screen.findByRole('button', { name: 'Liked 2' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Comment 0' })).toHaveAttribute('href', '/post/3');
    expect(screen.getByRole('link', { name: /355/ })).toHaveAttribute('href', '/post/3');
  });

  test('updates a like before the server answers', async () => {
    const user = userEvent.setup();
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed') return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
      if (path.endsWith('/like') && options.method === 'POST') {
        await gate;
        return { ok: true, status: 200, json: async () => ({ liked: true, like_count: 4 }) };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });

    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'Like 1' }));
    expect(screen.getByRole('button', { name: 'Liked 2' })).toBeInTheDocument();
    release();
    expect(await screen.findByRole('button', { name: 'Liked 4' })).toBeInTheDocument();
  });

  test('restores a like when the server rejects it', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      const path = String(url);
      if (path === '/api/feed') return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Could not like' }) };
    });

    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'Like 1' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Like 1' })).toBeInTheDocument();
    });
    expect(toast.error).toHaveBeenCalledWith('Could not like');
  });

  test('opens the leaderboard for the game on a post', async () => {
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ posts: [post], scope: 'everyone' }) });
    renderFeed();
    const game = await screen.findByRole('link', { name: /Krillion/ });
    expect(game).toHaveAttribute('href', '/board?game=krillion&period=today');
  });

  test('shares a score with its Daily Score rank', async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    toast.success = jest.fn();
    global.fetch.mockImplementation(async (url) => {
      const path = String(url);
      if (path === '/api/feed') return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
      if (path === '/api/feed/3') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ post: { ...post, global_rank: 2 } }),
        };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'Copy score' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalled();
    });
    expect(writeText.mock.calls[0][0]).toContain('The Daily Score | Krillion #74');
    expect(writeText.mock.calls[0][0]).toContain('Rank 2');
    expect(toast.success).toHaveBeenCalledWith('Copied');
  });

  test('pins the comment composer and lifts it above the keyboard on a phone', async () => {
    const user = userEvent.setup();
    window.matchMedia.mockImplementation((query) => ({
      matches: String(query).includes('max-width'),
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ comments: [] }),
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
    });
    const { act } = require('@testing-library/react');
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/post/3']}>
          <div className="flex h-96 flex-col">
            <ScoreCard post={post} viewerId={4} detail onChange={() => {}} />
          </div>
        </MemoryRouter>
      </Provider>
    );
    const field = await screen.findByLabelText('Comment');
    const composer = screen.getByTestId('comment-composer');
    expect(composer).toBeInTheDocument();
    expect(composer.style.position).toBe('');
    await user.click(field);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(composer.style.position).toBe('fixed');
    expect(composer.style.bottom).toBe('320px');
  });

  test('keeps the keyboard open when posting a comment', async () => {
    const user = userEvent.setup();
    window.matchMedia.mockImplementation((query) => ({
      matches: String(query).includes('max-width'),
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
    global.fetch.mockImplementation(async (url, options = {}) => {
      if (String(url).endsWith('/comments') && options.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            comment: { comment_id: 9, body: 'sharp', user: { user_id: 4, handle: 'ada', display_name: 'Ada' } },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ comments: [] }) };
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
    });
    const scrollTo = jest.fn();
    const previousScrollTo = Element.prototype.scrollTo;
    Element.prototype.scrollTo = scrollTo;
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/post/3']}>
          <div className="flex h-96 flex-col">
            <ScoreCard post={post} viewerId={4} detail onChange={() => {}} />
          </div>
        </MemoryRouter>
      </Provider>
    );
    const field = await screen.findByLabelText('Comment');
    await user.click(field);
    await user.type(field, 'sharp');
    scrollTo.mockClear();
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText('sharp')).toBeInTheDocument();
    expect(field).toHaveFocus();
    await waitFor(() => {
      expect(scrollTo).toHaveBeenCalled();
    });
    Element.prototype.scrollTo = previousScrollTo;
  });

  test('removes a chosen GIF and leaves posted pictures on the left', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path.includes('/api/gifs')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            gifs: [{ id: '1', url: 'https://media.giphy.com/a.gif', preview_url: 'https://media.giphy.com/a.gif', title: 'Cat' }],
          }),
        };
      }
      if (path.includes('/api/uploads/gif') && options.method === 'POST') {
        return { ok: true, status: 200, json: async () => ({ media: { media_url: '/uploads/a.gif' } }) };
      }
      if (path.endsWith('/comments')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            comments: [{
              comment_id: 1,
              body: 'sharp',
              image_url: '/uploads/posted.gif',
              user: { user_id: 8, display_name: 'Bea' },
            }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/post/3']}>
          <div className="flex h-96 flex-col">
            <ScoreCard post={post} viewerId={4} detail onChange={() => {}} />
          </div>
        </MemoryRouter>
      </Provider>
    );
    const picture = await screen.findByRole('img', { name: 'Picture' });
    expect(picture.className).toContain('object-left');
    expect(picture.className.split(' ')).not.toContain('w-full');
    await user.click(screen.getByRole('button', { name: 'GIF' }));
    await user.click(await screen.findByRole('button', { name: 'Cat' }));
    expect(await screen.findByRole('button', { name: 'Remove GIF' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Preview' }).className).toContain('object-left');
    await user.click(screen.getByRole('button', { name: 'Remove GIF' }));
    expect(screen.queryByRole('img', { name: 'Preview' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove GIF' })).not.toBeInTheDocument();
  });

  test('toasts a guest who likes and keeps the comment list', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      const path = String(url);
      if (path === '/api/feed') return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
      if (path.endsWith('/comments')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ comments: [{ comment_id: 1, body: 'sharp', user: { user_id: 8, display_name: 'Bea' } }] }),
        };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderFeed(null);
    await user.click(await screen.findByRole('button', { name: 'Like 1' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.getByTestId('where')).toHaveTextContent('/');
    expect(screen.getByRole('button', { name: 'Like 1' })).toBeInTheDocument();
    expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/like'))).toBe(false);
  });

  test('shows a portrait, a like, and a flag on a comment', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path.endsWith('/comments/1/like') && options.method === 'POST') {
        return { ok: true, status: 200, json: async () => ({ liked: true, like_count: 1 }) };
      }
      if (path.endsWith('/comments/1/report') && options.method === 'POST') {
        return { ok: true, status: 200, json: async () => ({ success: true, alreadyReported: false }) };
      }
      if (path.endsWith('/comments')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            comments: [{
              comment_id: 1,
              body: 'sharp',
              like_count: 0,
              liked: false,
              user: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: '/uploads/bea.png' },
            }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
    });
    const view = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/post/3']}>
          <ScoreCard post={post} viewerId={4} detail onChange={() => {}} />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByText('sharp')).toBeInTheDocument();
    expect(view.container.querySelector('img.portrait')).toHaveAttribute('src', '/uploads/bea.png');
    expect(screen.getAllByRole('link', { name: 'Bea' }).some((link) => link.getAttribute('href') === '/profile/bea')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Like 0' }));
    expect(await screen.findByRole('button', { name: 'Liked 1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Flag' }));
    const dialog = await screen.findByRole('dialog', { name: 'Flag comment' });
    expect(dialog).toHaveClass('max-h-[70dvh]');
    expect(within(dialog).getByRole('radiogroup')).toHaveClass('overflow-y-auto');
    expect(within(dialog).getByRole('button', { name: 'Submit' })).toBeDisabled();
    await user.click(within(dialog).getByRole('radio', { name: 'Something else' }));
    await user.click(within(dialog).getByRole('button', { name: 'Submit' }));
    expect(toast.error).toHaveBeenCalledWith('Add a short note');
    expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/report'))).toBe(false);
    await user.click(within(dialog).getByRole('radio', { name: 'Harassment or bullying' }));
    await user.click(within(dialog).getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Thanks — your flag was submitted'));
  });

  test('shows comments to a guest and toasts when they try to write', async () => {
    const user = userEvent.setup();
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ comments: [{ comment_id: 1, body: 'sharp', user: { user_id: 8, display_name: 'Bea' } }] }),
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/post/3']}>
          <ScoreCard post={post} detail onChange={() => {}} />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByText('sharp')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.queryByPlaceholderText('Comment')).not.toBeInTheDocument();
  });

  test('blurs a caption until the reader has played that game', async () => {
    const user = userEvent.setup();
    const captioned = { ...post, caption: 'Spoiler shelf' };
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ posts: [captioned], played: [] }),
    });
    renderFeed({ user_id: 4, handle: 'ada' });
    const hidden = await screen.findByRole('button', { name: 'Show caption' });
    expect(hidden.querySelector('span')).toHaveClass('blur-lg');
    expect(hidden.querySelector('span')).toHaveAttribute('aria-hidden', 'true');
    await user.click(hidden);
    expect(screen.getByText('Spoiler shelf')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show caption' })).not.toBeInTheDocument();
  });

  test('keeps a caption blurred when the reader filed that game on another puzzle', async () => {
    const captioned = { ...post, caption: 'Spoiler shelf', viewer_played: false };
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ posts: [captioned], played: ['krillion'] }),
    });
    renderFeed({ user_id: 4, handle: 'ada' });
    const hidden = await screen.findByRole('button', { name: 'Show caption' });
    expect(hidden.querySelector('span')).toHaveTextContent('Spoiler shelf');
    expect(hidden.querySelector('span')).toHaveAttribute('aria-hidden', 'true');
  });

  test('shows a caption when the reader has filed that puzzle', async () => {
    const captioned = { ...post, caption: 'Hey @bea', viewer_played: true };
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ posts: [captioned], played: [] }),
    });
    renderFeed({ user_id: 4, handle: 'ada' });
    expect(await screen.findByText('Hey')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@bea' })).toHaveAttribute('href', '/profile/bea');
    expect(screen.queryByRole('button', { name: 'Show caption' })).not.toBeInTheDocument();
  });

  test('keeps caption editing off the feed', async () => {
    const mine = {
      ...post,
      caption: 'Shelf of shrimp',
      user: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null },
    };
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ posts: [mine], played: ['krillion'] }),
    });
    renderFeed({ user_id: 4, handle: 'ada' });
    expect(await screen.findByText('Shelf of shrimp')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add caption' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit caption' })).not.toBeInTheDocument();
  });

  test('reports a failed load', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'Could not load the feed' }) });
    renderFeed();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the feed');
    expect(screen.queryByText('No scores yet.')).not.toBeInTheDocument();
  });

  test('paints the last feed before the next visit finishes loading', async () => {
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ posts: [post] }) });
    const first = renderFeed();
    expect(await screen.findByText('355')).toBeInTheDocument();
    first.unmount();

    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation(async () => {
      await gate;
      return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
    });
    renderFeed();
    expect(screen.getByText('355')).toBeInTheDocument();
    release();
  });
});
