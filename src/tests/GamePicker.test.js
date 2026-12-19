import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import GamePicker, { reorderGames } from '../components/Games/GamePicker';
import { clearGuest } from '../helpers/guestCache';
import rootReducer from '../store/rootReducer';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

describe('GamePicker', () => {
  beforeEach(() => {
    clearGuest();
  });

  test('shows a drag handle for each game', () => {
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <GamePicker onClose={() => {}} />
      </Provider>
    );
    expect(screen.getByRole('dialog', { name: 'Select Your Games' })).toHaveClass('max-h-[70dvh]', 'overflow-hidden');
    expect(screen.getByRole('button', { name: 'Reorder Map Tap' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reorder Wordle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Up' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Down' })).not.toBeInTheDocument();
  });

  test('moves a game in front of another', () => {
    const games = [
      { slug: 'map-tap', name: 'Map Tap' },
      { slug: 'krillion', name: 'Krillion' },
      { slug: 'wordle', name: 'Wordle' },
    ];
    expect(reorderGames(games, 'wordle', 'map-tap').map((game) => game.slug)).toEqual([
      'wordle',
      'map-tap',
      'krillion',
    ]);
    expect(reorderGames(games, 'wordle', 'wordle')).toBe(games);
  });

  test('flips a signed-in game before the save returns', async () => {
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/profile/games') && options.method === 'PUT') {
        await gate;
        return { ok: true, status: 200, json: async () => ({ games: [] }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          games: [
            { slug: 'map-tap', name: 'Map Tap', enabled: true },
            { slug: 'wordle', name: 'Wordle', enabled: true },
          ],
        }),
      };
    });
    const user = userEvent.setup();
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: { user_id: 4 }, isAuthenticated: true, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <GamePicker onClose={() => {}} />
      </Provider>
    );
    const ons = await screen.findAllByRole('button', { name: 'On' });
    await user.click(ons[0]);
    expect(await screen.findByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'false');
    expect(global.fetch.mock.calls.some((call) => call[1]?.method === 'PUT')).toBe(true);
    release();
  });
});
