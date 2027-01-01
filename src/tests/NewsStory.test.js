import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import toast from 'react-hot-toast';
import NewsStory from '../routes/NewsStory';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const story = {
  id: 'tiktok:1',
  kind: 'tiktok',
  headline: 'Today on the desk',
  created_at: '2026-12-30T16:00:00.000Z',
  like_count: 0,
  liked: false,
  comment_count: 0,
  game: null,
};

const renderStory = (viewer = { user_id: 4, handle: 'ada' }) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user: viewer, isAuthenticated: Boolean(viewer), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/news/tiktok%3A1']}>
        <Routes>
          <Route path="/news/:storyKey" element={<NewsStory />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

describe('NewsStory', () => {
  beforeEach(() => {
    visitClear();
    global.fetch = jest.fn();
    toast.error.mockClear();
  });

  test('shows the story and posts a comment', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/news/tiktok%3A1' && (!options.method || options.method === 'GET')) {
        return { ok: true, status: 200, json: async () => ({ story, comments: [] }) };
      }
      if (path.endsWith('/comments') && options.method === 'POST') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            comment: {
              comment_id: 9,
              body: body.body,
              user: { user_id: 4, handle: 'ada', display_name: 'Ada' },
            },
          }),
        };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });

    renderStory();
    expect(await screen.findByRole('heading', { name: 'Today on the desk' })).toBeInTheDocument();
    expect(screen.getByText('Dec 30, 2026')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Comments' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Comment'), 'sharp');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText('sharp')).toBeInTheDocument();
    const posted = global.fetch.mock.calls.find((call) => String(call[0]).endsWith('/comments') && call[1]?.method === 'POST');
    expect(JSON.parse(posted[1].body).body).toBe('sharp');
  });

  test('likes the story for a signed-in reader', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/news/tiktok%3A1' && (!options.method || options.method === 'GET')) {
        return { ok: true, status: 200, json: async () => ({ story, comments: [] }) };
      }
      if (path.endsWith('/like') && options.method === 'POST') {
        return { ok: true, status: 200, json: async () => ({ liked: true, like_count: 1 }) };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });

    renderStory();
    expect(await screen.findByRole('button', { name: 'Like 0' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Like 0' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Liked 1' })).toBeInTheDocument();
    });
  });

  test('kicks a new game story with New Game Added', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        story: {
          id: 'game:cinenerdle',
          kind: 'new_game',
          headline: 'CineNerdle is on The Daily Score',
          like_count: 0,
          liked: false,
          comment_count: 0,
          game: { slug: 'cinenerdle', name: 'CineNerdle' },
        },
        comments: [],
      }),
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: {
        auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/news/game%3Acinenerdle']}>
          <Routes>
            <Route path="/news/:storyKey" element={<NewsStory />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByRole('heading', { name: 'CineNerdle is on The Daily Score' })).toBeInTheDocument();
    expect(screen.getByText('New Game Added!')).toHaveClass('text-secondary');
    expect(screen.queryByText('CineNerdle')).not.toBeInTheDocument();
  });

  test('lists release notes on a Daily Score Update', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        story: {
          id: 'update:1',
          kind: 'product_update',
          headline: 'Daily Score Update: December 31, 2026',
          body: 'Ship CineNerdle\nKeep headlines to three lines',
          like_count: 0,
          liked: false,
          comment_count: 0,
          game: null,
        },
        comments: [],
      }),
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: {
        auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/news/update%3A1']}>
          <Routes>
            <Route path="/news/:storyKey" element={<NewsStory />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByRole('heading', { name: 'Daily Score Update: December 31, 2026' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Release Notes' })).toBeInTheDocument();
    expect(screen.getByRole('list')).toHaveTextContent('Ship CineNerdle');
    expect(screen.getByText('Keep headlines to three lines')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit release notes' })).not.toBeInTheDocument();
  });

  test('lets an admin edit release notes', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      const path = String(url);
      if (path === '/api/news/update%3A1' && (!options.method || options.method === 'GET')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            story: {
              id: 'update:1',
              kind: 'product_update',
              headline: 'Daily Score Update: December 31, 2026',
              body: 'Ship CineNerdle\nKeep headlines to three lines',
              like_count: 0,
              liked: false,
              comment_count: 0,
              game: null,
            },
            comments: [],
          }),
        };
      }
      if (path === '/api/news/update%3A1/notes' && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            story: {
              id: 'update:1',
              kind: 'product_update',
              headline: 'Daily Score Update: December 31, 2026',
              body: body.body,
              like_count: 0,
              liked: false,
              comment_count: 0,
              game: null,
            },
            comments: [],
          }),
        };
      }
      return { ok: false, status: 500, json: async () => ({ error: 'Request failed' }) };
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: {
        auth: { user: { user_id: 1, handle: 'will', is_admin: true }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/news/update%3A1']}>
          <Routes>
            <Route path="/news/:storyKey" element={<NewsStory />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByRole('button', { name: 'Edit release notes' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit release notes' }));
    expect(screen.getByRole('button', { name: 'Header' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Release Notes' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Ship CineNerdle')).toBeInTheDocument();
    const patched = global.fetch.mock.calls.find((call) => String(call[0]).endsWith('/notes') && call[1]?.method === 'PATCH');
    expect(JSON.parse(JSON.parse(patched[1].body).body)).toEqual([
      {
        type: 'bulleted-list',
        children: [
          { type: 'list-item', children: [{ text: 'Ship CineNerdle' }] },
          { type: 'list-item', children: [{ text: 'Keep headlines to three lines' }] },
        ],
      },
    ]);
  });

  test('shows Setting type while a persistent story loads', async () => {
    let release = () => {};
    global.fetch.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve({
        ok: true,
        status: 200,
        json: async () => ({
          story: {
            id: 'update:1',
            kind: 'product_update',
            headline: 'Daily Score Update: December 31, 2026',
            body: 'Ship CineNerdle',
            like_count: 0,
            liked: false,
            comment_count: 0,
            game: null,
          },
          comments: [],
        }),
      });
    }));
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: {
        auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/news/update%3A1']}>
          <Routes>
            <Route path="/news/:storyKey" element={<NewsStory />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText('Setting type…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { name: 'Daily Score Update: December 31, 2026' })).toBeInTheDocument();
  });

  test('shows Setting type while a new-game story loads', async () => {
    let release = () => {};
    global.fetch.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve({
        ok: true,
        status: 200,
        json: async () => ({
          story: {
            id: 'game:cinenerdle',
            kind: 'new_game',
            headline: 'CineNerdle is on The Daily Score',
            like_count: 0,
            liked: false,
            comment_count: 0,
            game: { slug: 'cinenerdle', name: 'CineNerdle' },
          },
          comments: [],
        }),
      });
    }));
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: {
        auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/news/game%3Acinenerdle']}>
          <Routes>
            <Route path="/news/:storyKey" element={<NewsStory />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText('Setting type…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { name: 'CineNerdle is on The Daily Score' })).toBeInTheDocument();
  });

  test('shows Setting type while a TikTok story loads', async () => {
    let release = () => {};
    global.fetch.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve({
        ok: true,
        status: 200,
        json: async () => ({ story, comments: [] }),
      });
    }));
    renderStory();
    expect(screen.getByText('Setting type…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { name: 'Today on the desk' })).toBeInTheDocument();
    expect(screen.getByText('Dec 30, 2026')).toBeInTheDocument();
  });

  test('shows a missing story', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ error: 'Story not found' }),
    });
    renderStory();
    expect(await screen.findByRole('alert')).toHaveTextContent('Story not found');
  });
});
