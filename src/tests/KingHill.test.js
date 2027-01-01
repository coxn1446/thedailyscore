import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import KingHill from '../components/Home/KingHill';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

const payload = {
  scope: 'everyone',
  today: '2026-12-29',
  kings: [
    {
      game: { slug: 'krillion', name: 'Krillion' },
      user: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null },
      days: 4,
      score_id: 11,
    },
    {
      game: { slug: 'wordle', name: 'Wordle' },
      user: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
      days: 2,
      score_id: 12,
    },
    {
      game: { slug: 'map-tap', name: 'Map Tap' },
      user: { user_id: 9, handle: 'cam', display_name: 'Cam', portrait_url: null },
      days: 1,
      score_id: 13,
    },
  ],
};

const renderHill = (scope = 'global', games = null) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <KingHill scope={scope} games={games} />
      </MemoryRouter>
    </Provider>
  );
};

describe('KingHill', () => {
  beforeEach(() => {
    visitClear();
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => payload }));
  });

  test('lists each king with the active streak', async () => {
    renderHill();
    expect(await screen.findByTestId('king-hill-krillion')).toHaveTextContent('You');
    expect(screen.getByTestId('king-hill')).toHaveClass('border', 'border-border-strong');
    expect(screen.getByRole('link', { name: 'You' }).parentElement).toHaveClass('flex-1', 'flex-row', 'justify-center');
    expect(screen.getByTestId('king-hill-krillion')).toHaveTextContent('4 days');
    expect(screen.getByRole('link', { name: 'Krillion' })).toBeInTheDocument();
    expect(screen.queryByText('Krillion')).not.toBeInTheDocument();
    expect(screen.getByTestId('king-hill-wordle')).toHaveTextContent('Bea');
    expect(screen.getByTestId('king-hill-wordle')).toHaveTextContent('2 days');
    expect(screen.queryByTestId('king-hill-map-tap')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'You' })).toHaveAttribute('href', '/profile');
    expect(screen.getByRole('link', { name: 'Bea' })).toHaveAttribute('href', '/profile/bea');
  });

  test('hides a game the reader turned off', async () => {
    renderHill('global', [{ slug: 'krillion', name: 'Krillion' }]);
    expect(await screen.findByTestId('king-hill-krillion')).toBeInTheDocument();
    expect(screen.queryByTestId('king-hill-wordle')).not.toBeInTheDocument();
  });

  test('reads no kings today when the list is empty', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ scope: 'everyone', today: '2026-12-29', kings: [] }),
    }));
    renderHill();
    expect(await screen.findByText('No kings today.')).toBeInTheDocument();
  });

  test('lists the longest streak first', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        ...payload,
        kings: [
          { ...payload.kings[0], days: 2 },
          { ...payload.kings[1], days: 8 },
        ],
      }),
    }));
    renderHill('global', [
      { slug: 'krillion', name: 'Krillion' },
      { slug: 'wordle', name: 'Wordle' },
    ]);
    const rows = await screen.findAllByTestId(/king-hill-/);
    expect(rows.map((row) => row.getAttribute('data-testid'))).toEqual([
      'king-hill-wordle',
      'king-hill-krillion',
    ]);
  });

  test('asks for friends kings when Home is on Friends', async () => {
    renderHill('friends');
    await waitFor(() => {
      expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/hill') && String(call[0]).includes('scope=friends'))).toBe(true);
    });
  });
});
