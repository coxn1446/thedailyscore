import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import Feed from '../routes/Feed';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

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
  });
});
