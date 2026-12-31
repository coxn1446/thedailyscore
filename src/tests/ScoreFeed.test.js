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

const layoutDescriptor = (name) => {
  let proto = HTMLElement.prototype;
  while (proto && !Object.getOwnPropertyDescriptor(proto, name)) {
    proto = Object.getPrototypeOf(proto);
  }
  return { proto, descriptor: Object.getOwnPropertyDescriptor(proto, name) };
};

const mockSnippetLayout = ({ boxWidth, boxHeight, snippetWidth, snippetHeight }) => {
  const specs = [
    ['clientWidth', (node) => node.classList?.contains('feed-snippet-box'), boxWidth],
    ['clientHeight', (node) => node.classList?.contains('feed-snippet-box'), boxHeight],
    ['offsetWidth', (node) => node.classList?.contains('feed-snippet'), snippetWidth],
    ['offsetHeight', (node) => node.classList?.contains('feed-snippet'), snippetHeight],
  ];
  const restores = specs.map(([name, match, value]) => {
    const { proto, descriptor } = layoutDescriptor(name);
    Object.defineProperty(proto, name, {
      configurable: true,
      get() {
        return match(this) ? value : descriptor.get.call(this);
      },
    });
    return () => Object.defineProperty(proto, name, descriptor);
  });
  return () => restores.forEach((restore) => restore());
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
      if (String(url) === '/api/feed' || String(url).startsWith('/api/feed?')) {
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
      if (path === '/api/feed' || path.startsWith('/api/feed?')) return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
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
    expect(screen.getByText('355')).toHaveClass('text-headline-xl');
    expect(screen.getByRole('button', { name: 'Liked 2' }).parentElement).toHaveClass('w-full');
    expect(screen.getByRole('button', { name: 'Liked 2' }).parentElement).not.toHaveClass('border-t');
    expect(screen.queryByText('#74')).not.toBeInTheDocument();
    expect(screen.getByText('🐟').closest('.feed-snippet-box')).toBeTruthy();
    expect(screen.getByText('🐟').closest('.feed-snippet-box')).toHaveClass('p-space-xs', 'items-center', 'justify-center', 'min-h-32', 'bg-inset', 'border');
    expect(screen.getByText('355').closest('.grid-cols-3')).toBeTruthy();
    expect(screen.getByText('355').closest('article')).toHaveClass('border-t-2', 'border-t-game-krillion');
  });

  test('scales a short paste to 75% of the previous fill', async () => {
    const restore = mockSnippetLayout({
      boxWidth: 233,
      boxHeight: 110,
      snippetWidth: 105,
      snippetHeight: 24,
    });
    try {
      global.fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          posts: [{
            ...post,
            snippet: '🐟🦑🦑⬛🦑🦑🦑',
            featured_trophies: [{
              trophy_id: 'podium_gold',
              title: 'Gold Podium · Krillion',
              description: 'Finished first globally for a day.',
              game_slug: 'krillion',
            }],
          }],
        }),
      });
      renderFeed();
      const paste = await screen.findByText('🐟🦑🦑⬛🦑🦑🦑');
      expect(paste).toHaveClass('feed-snippet', 'text-body-md');
      expect(Number(paste.style.getPropertyValue('--feed-snippet-scale'))).toBeCloseTo(1.664);
      expect(screen.getByText('355')).toHaveClass('text-headline-xl');
    } finally {
      restore();
    }
  });

  test('leaves a paste that already fills the feed column unscaled', async () => {
    const restore = mockSnippetLayout({
      boxWidth: 233,
      boxHeight: 120,
      snippetWidth: 102,
      snippetHeight: 120,
    });
    try {
      global.fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          posts: [{
            ...post,
            snippet: '🟥🟥⬜⬜⬜ 38\n🟥🟥🟥⬜⬜ 67\n🟥🟥🟥⬜⬜ 60\n🟥🟥🟥🟥🟥 96\n🟥🟥🟥🟥🟥 91',
            score: 352,
            game: { slug: 'size-it-up', name: 'Size it Up', rank_basis: 'score', guess_cap: null },
          }],
        }),
      });
      renderFeed();
      const paste = await screen.findByText(/🟥🟥⬜⬜⬜ 38/);
      expect(paste.style.getPropertyValue('--feed-snippet-scale')).toBe('1');
    } finally {
      restore();
    }
  });

  test('keeps feed paste smaller than the overall score', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        posts: [{
          ...post,
          snippet: 'top 65% · niche 59/100\n📦🚇📦🥯🧳📦📸',
          score: 145,
          game: { slug: 'krillion-nyc', name: 'Krillion (NYC)', rank_basis: 'score', guess_cap: null },
        }],
      }),
    });
    renderFeed();
    const paste = await screen.findByText(/top 65%/);
    const score = screen.getByText('145');
    expect(paste).toHaveClass('feed-snippet', 'text-body-md');
    expect(score).toHaveClass('text-headline-xl');
    expect(paste).not.toHaveClass('text-headline-xl');
  });

  test('puts portrait, game icon, and score above the name, game, and time', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        posts: [{
          ...post,
          caption: 'Shelf of shrimp',
          viewer_played: true,
          featured_trophies: [{
            trophy_id: 'podium_gold',
            title: 'Gold Podium · Krillion',
            description: 'Finished first globally for a day.',
            game_slug: 'krillion',
          }],
        }],
      }),
    });
    renderFeed();
    const game = await screen.findByRole('link', { name: 'Krillion' });
    const portrait = screen.getAllByRole('link', { name: 'Bea' })[0];
    const name = screen.getAllByRole('link', { name: 'Bea' })[1];
    const score = screen.getByText('355');
    const when = screen.getByText('5m ago');
    const caption = screen.getByText('Shelf of shrimp');
    const paste = screen.getByText('🐟');
    const seal = screen.getByRole('button', { name: 'Gold Podium · Krillion' });
    const header = score.closest('.grid-cols-3');
    expect(header).toContainElement(portrait);
    expect(header).toContainElement(game);
    expect(header).toContainElement(name);
    expect(header).toContainElement(when);
    expect(header).not.toContainElement(paste);
    expect(header).not.toContainElement(seal);
    expect(portrait.compareDocumentPosition(game) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(game.compareDocumentPosition(score) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(portrait.parentElement).toHaveClass('h-12', 'items-center', 'justify-center');
    expect(game.querySelector('.h-12.w-12')).toBeTruthy();
    expect(score.parentElement.parentElement).toHaveClass('h-12', 'items-center', 'justify-center');
    expect(name).toHaveClass('text-caption', 'text-center');
    expect(game).toHaveTextContent('Krillion');
    expect(when).toHaveClass('text-caption', 'text-center');
    expect(portrait.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(score.compareDocumentPosition(when) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(when.compareDocumentPosition(caption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(caption.compareDocumentPosition(paste) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(paste.compareDocumentPosition(seal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(paste.closest('.feed-snippet-box')).toHaveClass('items-center', 'justify-center');
    expect(paste).toHaveClass('text-center');
    expect(screen.getByText('Achievements')).toBeInTheDocument();
    expect(seal.querySelector('img')).toBeNull();
    expect(screen.getByText('Achievements').parentElement.parentElement).toHaveClass('justify-end', 'mb-space-md');
    expect(screen.getByRole('button', { name: 'Like 1' }).compareDocumentPosition(seal) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  test('left-aligns Songless, Time Guesser, and CTTP paste text and keeps the block centered', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        posts: [
          {
            ...post,
            score_id: 11,
            snippet: '⬜⬜🟥⬜⬜ [Top Hits]\n⬜⬜⬜⬜⬜ [Pop]',
            game: { slug: 'songless', name: 'Songless', rank_basis: 'score', guess_cap: null },
          },
          {
            ...post,
            score_id: 12,
            snippet: '1️⃣ 🏆5,153 · 📅 0y · 🌍 3462.0mi\n2️⃣ 🏆7,004 · 📅 10y · 🌍 215.3mi',
            game: { slug: 'time-guesser', name: 'Time Guesser', rank_basis: 'score', guess_cap: null },
          },
          {
            ...post,
            score_id: 13,
            snippet: '🏈 NFL: 83\n🏀 NBA: 42\n⚾ MLB: 0',
            game: { slug: 'closest-to-the-pin', name: 'Closest To The Pin', rank_basis: 'score', guess_cap: null },
          },
        ],
      }),
    });
    renderFeed();
    const songless = await screen.findByText(/Top Hits/);
    const timeGuesser = screen.getByText(/3462.0mi/);
    const pin = screen.getByText(/NFL: 83/);
    [songless, timeGuesser, pin].forEach((paste) => {
      expect(paste).toHaveClass('feed-snippet', 'text-left');
      expect(paste).not.toHaveClass('text-center');
      expect(paste.closest('.feed-snippet-box')).toHaveClass('items-center', 'justify-center');
    });
  });

  test('updates a like before the server answers', async () => {
    const user = userEvent.setup();
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed' || path.startsWith('/api/feed?')) return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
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
      if (path === '/api/feed' || path.startsWith('/api/feed?')) return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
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
      if (path === '/api/feed' || path.startsWith('/api/feed?')) return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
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
      if (path === '/api/feed' || path.startsWith('/api/feed?')) return { ok: true, status: 200, json: async () => ({ posts: [post] }) };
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
    expect(dialog).toHaveClass('max-h-full');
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

  test('asks for the friends feed when that scope is on', async () => {
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ posts: [post], scope: 'friends' }) });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: {
        auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter>
          <ScoreFeed feedScope="friends" />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByText('Bea')).toBeInTheDocument();
    expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/feed?scope=friends'))).toBe(true);
  });

  test('shows a Songless point total instead of clip seconds', async () => {
    const songlessPost = {
      ...post,
      score: 81,
      songless_total: true,
      snippet: 'Songless',
      game: { slug: 'songless', name: 'Songless', rank_basis: 'score', guess_cap: null },
    };
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ posts: [songlessPost] }) });
    renderFeed();
    expect(await screen.findByText('81')).toBeInTheDocument();
    expect(screen.queryByText('0.1s')).not.toBeInTheDocument();
    expect(screen.queryByText('81s')).not.toBeInTheDocument();
  });
});
