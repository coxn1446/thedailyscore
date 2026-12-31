import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import toast from 'react-hot-toast';
import Post from '../routes/Post';
import rootReducer from '../store/rootReducer';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const post = {
  score_id: 3,
  puzzle_number: 74,
  snippet: '🐟',
  score: 355,
  guesses: null,
  solved: true,
  image_url: null,
  like_count: 0,
  liked: false,
  comment_count: 0,
  user: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
  game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score', guess_cap: null },
};

const renderPost = (viewer = { user_id: 4, handle: 'ada' }) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user: viewer, isAuthenticated: true, isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/post/3']}>
        <Routes>
          <Route path="/post/:scoreId" element={<Post />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

describe('Post', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
    toast.error.mockClear();
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
  });

  test('shows the score with the comment list already open', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed/3') return { ok: true, status: 200, json: async () => ({ post }) };
      if (path.endsWith('/comments') && options.method === 'POST') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            comment: {
              comment_id: 9,
              body: body.body,
              image_url: body.image_url || null,
              user: { user_id: 4, handle: 'ada', display_name: 'Ada' },
            },
          }),
        };
      }
      if (path.endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (path === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      if (path === '/api/uploads') {
        return { ok: true, status: 201, json: async () => ({ media: { media_url: '/uploads/desk.png' } }) };
      }
      if (path.endsWith('/comments/9')) return { ok: true, status: 200, json: async () => ({ ok: true }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });

    renderPost();
    expect(screen.getByRole('button', { name: '← Back' })).toBeInTheDocument();
    expect(await screen.findByText('355')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Comments' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit caption' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Bea/ })).toHaveAttribute('href', '/profile/bea');
    expect(screen.getByRole('button', { name: /Back/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Krillion/ })).toHaveAttribute('href', '/board?game=krillion&period=today');
    expect(screen.getByLabelText('Comment')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Comment'), 'sharp');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText('sharp')).toBeInTheDocument();

    const file = new File(['img'], 'desk.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Picture'), file);
    expect(await screen.findByRole('img', { name: 'Preview' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Picture' })).toHaveAttribute('src', '/uploads/desk.png');
    });

    const posted = global.fetch.mock.calls.find((call) => String(call[0]).endsWith('/comments') && call[1]?.method === 'POST');
    expect(JSON.parse(posted[1].body).body).toBe('sharp');

    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
    await waitFor(() => {
      expect(screen.queryByText('sharp')).not.toBeInTheDocument();
    });
  });

  test('shows upload progress and opens the picture', async () => {
    const user = userEvent.setup();
    let releaseUpload = () => {};
    const gate = new Promise((resolve) => {
      releaseUpload = resolve;
    });
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed/3') return { ok: true, status: 200, json: async () => ({ post }) };
      if (path.endsWith('/comments') && options.method === 'POST') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            comment: {
              comment_id: 9,
              body: body.body,
              image_url: body.image_url || null,
              user: { user_id: 4, handle: 'ada', display_name: 'Ada' },
            },
          }),
        };
      }
      if (path.endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (path === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      if (path === '/api/uploads') {
        await gate;
        return { ok: true, status: 201, json: async () => ({ media: { media_url: '/uploads/desk.png' } }) };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });

    renderPost();
    expect(await screen.findByLabelText('Comment')).toBeInTheDocument();
    const file = new File(['img'], 'desk.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Picture'), file);
    await user.click(screen.getByRole('button', { name: 'Open preview' }));
    expect(screen.getByRole('dialog', { name: 'Picture' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByRole('progressbar', { name: 'Uploading' })).toBeInTheDocument();
    releaseUpload();
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Picture' })).toHaveAttribute('src', '/uploads/desk.png');
    });
    expect(screen.queryByRole('progressbar', { name: 'Uploading' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open picture' }));
    const dialog = screen.getByRole('dialog', { name: 'Picture' });
    expect(dialog).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Larger' })).not.toBeInTheDocument();
    expect(dialog.querySelector('img')).toHaveClass('max-h-full', 'max-w-full');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Picture' })).not.toBeInTheDocument();
  });

  test('shows your score and share grid beside theirs', async () => {
    global.fetch.mockImplementation(async (url) => {
      if (String(url) === '/api/feed/3') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            post: {
              ...post,
              featured_trophies: [{
                trophy_id: 'podium_bronze',
                title: 'Bronze Podium · Krillion',
                description: 'Finished third globally for a day.',
                game_slug: 'krillion',
              }],
            },
            viewer_score: {
              score_id: 9,
              score: 400,
              guesses: null,
              solved: true,
              snippet: '🦑',
              game: post.game,
              featured_trophies: [{
                trophy_id: 'new_high_gold',
                title: 'Gold New High · Krillion',
                description: 'Your best score in this game.',
                game_slug: 'krillion',
              }],
            },
          }),
        };
      }
      if (String(url).endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (String(url) === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderPost();
    expect(await screen.findByRole('link', { name: 'Bea' })).toHaveAttribute('href', '/profile/bea');
    expect(screen.getByRole('link', { name: 'You' })).toHaveAttribute('href', '/profile');
    expect(screen.getByText('Bea')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    const mark = screen.getByRole('img', { name: 'The Daily Score' });
    expect(mark).toBeInTheDocument();
    expect(mark.parentElement).toHaveClass('wordmark-plate');
    expect(screen.getByText('(AVG)')).toBeInTheDocument();
    expect(screen.getByText('355')).toBeInTheDocument();
    expect(screen.getByText('400')).toBeInTheDocument();
    expect(screen.getByText('🐟')).toBeInTheDocument();
    expect(screen.getByText('🦑')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bronze Podium · Krillion' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gold New High · Krillion' })).toBeInTheDocument();
    expect(screen.getByText('355').parentElement).toHaveClass('justify-between');
    expect(screen.getByText('400').parentElement).toHaveClass('justify-between');
  });

  test('aligns Wordle compare scores on the right', async () => {
    const wordle = {
      ...post,
      snippet: '⬛⬛🟨⬛⬛\n⬛🟩⬛⬛🟨\n🟩🟩🟩🟩🟩',
      score: null,
      guesses: 3,
      solved: true,
      game: { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guess_cap: 6 },
    };
    global.fetch.mockImplementation(async (url) => {
      if (String(url) === '/api/feed/3') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            post: wordle,
            viewer_score: {
              score_id: 9,
              score: null,
              guesses: 4,
              solved: true,
              snippet: '⬛⬛⬛⬛⬛\n🟩🟩🟩🟩🟩',
              game: wordle.game,
            },
            day_average: {
              score: null,
              guesses: 4.2,
              solved: true,
              game: wordle.game,
            },
          }),
        };
      }
      if (String(url).endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (String(url) === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderPost();
    expect(await screen.findByText('3/6')).toBeInTheDocument();
    expect(screen.getByText('4/6')).toBeInTheDocument();
    expect(screen.getByText('4.2/6')).toBeInTheDocument();
    expect(screen.getByText('3/6')).toHaveClass('text-right', 'text-headline-md');
    expect(screen.getByText('4/6')).toHaveClass('text-right', 'text-headline-md');
    expect(screen.getByText('4.2/6')).toHaveClass('text-right', 'text-headline-md');
    expect(screen.getByText('3/6').parentElement).toHaveClass('justify-between');
    expect(screen.getByText('4/6').parentElement).toHaveClass('justify-between');
    expect(screen.getByText('4.2/6').parentElement).toHaveClass('justify-between');
  });

  test('edits your caption from the pencil beside Back', async () => {
    const user = userEvent.setup();
    const mine = {
      ...post,
      caption: 'Shelf',
      user: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null },
    };
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed/3') return { ok: true, status: 200, json: async () => ({ post: mine, played: ['krillion'] }) };
      if (path === '/api/feed/3/caption' && options.method === 'PATCH') {
        return { ok: true, status: 200, json: async () => ({ caption: 'After the bell' }) };
      }
      if (path.endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (path === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderPost();
    const pencil = await screen.findByRole('button', { name: 'Edit caption' });
    expect(pencil).toHaveTextContent('Edit');
    expect(pencil.parentElement).toHaveClass('flex', 'items-center');
    expect(screen.getByRole('button', { name: '← Back' }).compareDocumentPosition(pencil) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(pencil);
    const field = screen.getByLabelText('Caption');
    expect(field).toHaveValue('Shelf');
    await user.clear(field);
    await user.type(field, 'After the bell');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('After the bell')).toBeInTheDocument();
    expect(screen.queryByLabelText('Caption')).not.toBeInTheDocument();
    const call = global.fetch.mock.calls.find((entry) => String(entry[0]) === '/api/feed/3/caption');
    expect(JSON.parse(call[1].body).caption).toBe('After the bell');
  });

  test('reports a missing score', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 404, json: async () => ({ error: 'Score not found' }) });
    renderPost();
    expect(await screen.findByRole('alert')).toHaveTextContent('Score not found');
  });

  test('shows a comment before the server answers', async () => {
    const user = userEvent.setup();
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed/3') return { ok: true, status: 200, json: async () => ({ post }) };
      if (path.endsWith('/comments') && options.method === 'POST') {
        await gate;
        return {
          ok: true,
          status: 201,
          json: async () => ({
            comment: { comment_id: 9, body: 'sharp', user: { user_id: 4, handle: 'ada', display_name: 'Ada' } },
          }),
        };
      }
      if (path.endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (path === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderPost();
    await user.type(await screen.findByLabelText('Comment'), 'sharp');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(screen.getByText('sharp')).toBeInTheDocument();
    release();
    expect(await screen.findByText('sharp')).toBeInTheDocument();
  });

  test('removes a comment before the delete returns', async () => {
    const user = userEvent.setup();
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/feed/3') return { ok: true, status: 200, json: async () => ({ post }) };
      if (path.endsWith('/comments/9') && options.method === 'DELETE') {
        await gate;
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      if (path.endsWith('/comments')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            comments: [{ comment_id: 9, body: 'sharp', user: { user_id: 4, handle: 'ada', display_name: 'Ada' } }],
          }),
        };
      }
      if (path === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderPost();
    expect(await screen.findByText('sharp')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByText('sharp')).not.toBeInTheDocument();
    release();
  });

  test('shows a Songless point total on the post', async () => {
    const songlessPost = {
      ...post,
      score: 81,
      songless_total: true,
      snippet: 'Songless',
      game: { slug: 'songless', name: 'Songless', rank_basis: 'score', guess_cap: null },
    };
    global.fetch.mockImplementation(async (url) => {
      const path = String(url);
      if (path === '/api/feed/3') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            post: songlessPost,
            day_average: { score: 43, songless_total: true, game: songlessPost.game },
          }),
        };
      }
      if (path.endsWith('/comments')) return { ok: true, status: 200, json: async () => ({ comments: [] }) };
      if (path === '/api/friends') return { ok: true, status: 200, json: async () => ({ friends: [] }) };
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    renderPost();
    expect(await screen.findByText('81')).toBeInTheDocument();
    expect(screen.getByText('43')).toBeInTheDocument();
    expect(screen.queryByText('0.1s')).not.toBeInTheDocument();
    expect(screen.queryByText('81s')).not.toBeInTheDocument();
  });
});