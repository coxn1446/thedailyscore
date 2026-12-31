import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import JustPlayed from '../components/Home/JustPlayed';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

jest.mock('../utils/relativeTime', () => ({
  relativeTime: (value) => (value ? '5m ago' : ''),
}));

const post = (scoreId, name) => ({
  score_id: scoreId,
  puzzle_number: 74,
  snippet: '🐟',
  score: 355,
  guesses: null,
  solved: true,
  created_at: '2026-12-29T12:00:00.000Z',
  image_url: null,
  like_count: 0,
  liked: false,
  comment_count: 0,
  user: { user_id: scoreId, handle: name.toLowerCase(), display_name: name, portrait_url: null },
  game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score', guess_cap: null },
});

const renderJustPlayed = (scope = 'global') => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <JustPlayed scope={scope} />
      </MemoryRouter>
    </Provider>
  );
};

describe('JustPlayed', () => {
  beforeEach(() => {
    visitClear();
    const { Capacitor } = require('@capacitor/core');
    Capacitor.isNativePlatform.mockReturnValue(false);
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/feed')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            posts: [post(1, 'Ada'), post(2, 'Bea'), post(3, 'Cam'), post(4, 'Dee')],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
  });

  test('lists the last three site posts and links to the feed', async () => {
    renderJustPlayed();
    expect(await screen.findByText('Ada')).toBeInTheDocument();
    expect(screen.getByText('Bea')).toBeInTheDocument();
    expect(screen.getByText('Cam')).toBeInTheDocument();
    expect(screen.queryByText('Dee')).not.toBeInTheDocument();
    const viewAll = screen.getByRole('link', { name: 'View All' });
    expect(viewAll).toHaveAttribute('href', '/feed');
    expect(viewAll).toHaveClass('underline');
    expect(viewAll).toHaveAttribute('data-track', 'View All');
    expect(screen.getByText('Just Played').parentElement).toContainElement(viewAll);
    expect(screen.getByText('Just Played').parentElement).toHaveClass('justify-between');
    expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/feed?scope=global'))).toBe(true);
  });

  test('asks for friends posts when Home is on Friends', async () => {
    renderJustPlayed('friends');
    expect(await screen.findByText('Ada')).toBeInTheDocument();
    expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/feed?scope=friends'))).toBe(true);
  });
});
