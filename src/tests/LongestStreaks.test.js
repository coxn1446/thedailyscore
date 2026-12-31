import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import LongestStreaks from '../components/Home/LongestStreaks';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

const payload = {
  scope: 'everyone',
  today: '2026-12-29',
  streaks: [
    {
      game: { slug: 'krillion', name: 'Krillion' },
      user: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null },
      days: 45,
    },
    {
      game: { slug: 'wordle', name: 'Wordle' },
      user: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
      days: 12,
    },
    {
      game: { slug: 'map-tap', name: 'Map Tap' },
      user: { user_id: 9, handle: 'cam', display_name: 'Cam', portrait_url: null },
      days: 1,
    },
  ],
};

const renderStreaks = (scope = 'global', games = null) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <LongestStreaks scope={scope} games={games} />
      </MemoryRouter>
    </Provider>
  );
};

describe('LongestStreaks', () => {
  beforeEach(() => {
    visitClear();
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => payload }));
  });

  test('lists each streak with the portrait, name, and days', async () => {
    renderStreaks();
    expect(await screen.findByTestId('longest-streaks-krillion-ada')).toHaveTextContent('You');
    expect(screen.getByTestId('longest-streaks')).toHaveClass('border', 'border-border-strong');
    expect(screen.getByRole('link', { name: 'You' }).parentElement).toHaveClass('flex-1', 'flex-row', 'justify-center');
    expect(screen.getByTestId('longest-streaks-krillion-ada')).toHaveTextContent('45 days');
    expect(screen.getByRole('link', { name: 'Krillion' })).toBeInTheDocument();
    expect(screen.queryByText('Krillion')).not.toBeInTheDocument();
    expect(screen.getByTestId('longest-streaks-wordle-bea')).toHaveTextContent('Bea');
    expect(screen.getByTestId('longest-streaks-wordle-bea')).toHaveTextContent('12 days');
    expect(screen.queryByTestId('longest-streaks-map-tap-cam')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'You' })).toHaveAttribute('href', '/profile');
    expect(screen.getByRole('link', { name: 'Bea' })).toHaveAttribute('href', '/profile/bea');
  });

  test('hides a game the reader turned off', async () => {
    renderStreaks('global', [{ slug: 'krillion', name: 'Krillion' }]);
    expect(await screen.findByTestId('longest-streaks-krillion-ada')).toBeInTheDocument();
    expect(screen.queryByTestId('longest-streaks-wordle-bea')).not.toBeInTheDocument();
  });

  test('reads no streaks today when the list is empty', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ scope: 'everyone', today: '2026-12-29', streaks: [] }),
    }));
    renderStreaks();
    expect(await screen.findByText('No streaks today.')).toBeInTheDocument();
  });

  test('asks for friends streaks when Home is on Friends', async () => {
    renderStreaks('friends');
    await waitFor(() => {
      expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/streaks') && String(call[0]).includes('scope=friends'))).toBe(true);
    });
  });

  test('keeps the ten longest streaks', async () => {
    const streaks = Array.from({ length: 12 }, (_, index) => ({
      game: { slug: 'krillion', name: 'Krillion' },
      user: { user_id: index + 1, handle: `p${index + 1}`, display_name: `P${index + 1}`, portrait_url: null },
      days: 20 - index,
    }));
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ scope: 'everyone', today: '2026-12-29', streaks }),
    }));
    renderStreaks();
    expect(await screen.findByTestId('longest-streaks-krillion-p1')).toHaveTextContent('20 days');
    expect(screen.getByTestId('longest-streaks-krillion-p10')).toHaveTextContent('11 days');
    expect(screen.queryByTestId('longest-streaks-krillion-p11')).not.toBeInTheDocument();
  });
});
