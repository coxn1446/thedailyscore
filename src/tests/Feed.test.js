import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import Feed from '../routes/Feed';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';
import toast from 'react-hot-toast';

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
  created_at: '2026-12-29T12:00:00.000Z',
  image_url: null,
  like_count: 1,
  liked: false,
  comment_count: 0,
  user: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
  game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score', guess_cap: null },
};

describe('Feed', () => {
  beforeEach(() => {
    visitClear();
    const { Capacitor } = require('@capacitor/core');
    Capacitor.isNativePlatform.mockReturnValue(false);
    global.fetch = jest.fn(async (url) => {
      if (String(url) === '/api/feed' || String(url).startsWith('/api/feed?')) {
        return { ok: true, status: 200, json: async () => ({ posts: [post], scope: 'everyone' }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
  });

  test('lists the old feed', async () => {
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <MemoryRouter>
          <Feed />
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByRole('heading', { name: 'Feed' })).toBeInTheDocument();
    expect(await screen.findByText('Bea')).toBeInTheDocument();
    expect(screen.getByTestId('desk-feed')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Feed scope' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Feed scope' })).toHaveClass('inline-flex', 'border', 'border-border-strong');
    expect(screen.getByRole('button', { name: 'Global' })).toHaveClass('bg-primary', 'text-on-primary');
  });

  test('saves Friends and asks for the friends feed', async () => {
    const user = userEvent.setup();
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <MemoryRouter>
          <Feed />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByText('Bea')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Friends' }));
    await waitFor(() => {
      expect(global.fetch.mock.calls.some((call) => (
        String(call[0]) === '/api/profile'
        && call[1]?.method === 'PATCH'
        && String(call[1]?.body || '').includes('"feed_scope":"friends"')
      ))).toBe(true);
      expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/feed?scope=friends'))).toBe(true);
    });
  });

  test('toasts a guest who chooses Friends', async () => {
    const user = userEvent.setup();
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <MemoryRouter>
          <Feed />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByText('Bea')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.getByRole('button', { name: 'Global' })).toHaveAttribute('aria-pressed', 'true');
  });
});
