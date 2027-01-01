import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import YouVsUsual from '../components/Home/YouVsUsual';
import { clearGuest, fileGuestScore } from '../helpers/guestCache';
import { SCORE_POSTED } from '../helpers/scoreHelpers';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

const payload = {
  on: '2026-12-29',
  games: [
    {
      slug: 'map-tap',
      name: 'Map Tap',
      rank_basis: 'score',
      score: 874,
      solved: true,
      usual: 802,
      outcome: 'better',
      personal_best: false,
      bar: 72 / 802,
      delta: 72,
    },
    {
      slug: 'wordle',
      name: 'Wordle',
      rank_basis: 'guesses',
      guess_cap: 6,
      guesses: 4,
      solved: true,
      usual: 4.5,
      outcome: 'better',
      personal_best: false,
      bar: 0.5 / 4.5,
      delta: 0.5,
    },
    {
      slug: 'redactle',
      name: 'Redactle',
      rank_basis: 'guesses',
      guesses: 2,
      solved: true,
      usual: 47,
      outcome: 'better',
      personal_best: true,
      bar: 45 / 47,
      delta: 45,
    },
  ],
};

const renderUsual = (user = { user_id: 4, handle: 'ada' }, games = null) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: { user, isAuthenticated: Boolean(user), isLoading: false } },
  });
  return render(
    <Provider store={store}>
      <YouVsUsual games={games} />
    </Provider>
  );
};

describe('YouVsUsual', () => {
  beforeEach(() => {
    visitClear();
    clearGuest();
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => payload }));
  });

  afterEach(() => {
    clearGuest();
  });

  test('lists today’s games against the usual', async () => {
    renderUsual();
    expect(await screen.findByTestId('you-vs-usual')).toHaveClass('border', 'border-border-strong');
    expect(screen.getByRole('heading', { name: 'You vs. your usual' })).toBeInTheDocument();
    expect(await screen.findByText('Better than usual in all three.')).toBeInTheDocument();
    expect(screen.queryByText(/streak/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('you-vs-usual-map-tap')).toHaveTextContent('874');
    expect(screen.getByTestId('you-vs-usual-map-tap')).toHaveTextContent("Your usual is 802. That's 72 better.");
    expect(screen.getByTestId('you-vs-usual-map-tap').querySelector('svg')).toHaveAttribute('preserveAspectRatio', 'none');
    expect(screen.getByTestId('you-vs-usual-map-tap').querySelector('svg')).toHaveClass('w-full');
    expect(screen.getByTestId('you-vs-usual-map-tap').querySelector('.fill-game-wordle')).toBeTruthy();
    expect(screen.getByTestId('you-vs-usual-wordle').querySelector('.fill-game-wordle')).toBeTruthy();
    expect(screen.getByTestId('you-vs-usual-wordle')).toHaveTextContent('4/6');
    expect(screen.getByTestId('you-vs-usual-wordle')).toHaveTextContent('Half a guess better.');
    expect(screen.getByTestId('you-vs-usual-redactle')).toHaveTextContent("Best you've ever done.");
  });

  test('hides the block when nothing is filed today', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ on: '2026-12-29', games: [] }),
    }));
    renderUsual();
    expect(screen.getByText('Setting type…')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('you-vs-usual')).not.toBeInTheDocument();
    });
  });

  test('hides a game the reader turned off', async () => {
    renderUsual({ user_id: 4, handle: 'ada' }, [{ slug: 'map-tap', name: 'Map Tap' }]);
    expect(await screen.findByTestId('you-vs-usual-map-tap')).toBeInTheDocument();
    expect(screen.queryByTestId('you-vs-usual-wordle')).not.toBeInTheDocument();
  });

  test('reads a guest usual from scores on this device', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    fileGuestScore('Map Tap prior', {
      game: { slug: 'map-tap', name: 'Map Tap', rank_basis: 'score', sort_direction: 'higher' },
      puzzle_number: 1,
      score: 802,
      solved: true,
      played_on: '2026-12-01',
    });
    fileGuestScore('Map Tap today', {
      game: { slug: 'map-tap', name: 'Map Tap', rank_basis: 'score', sort_direction: 'higher' },
      puzzle_number: 2,
      score: 874,
      solved: true,
      played_on: today,
    });
    renderUsual(null);
    expect(await screen.findByTestId('you-vs-usual-map-tap')).toHaveTextContent("Your usual is 802. Best you've ever done.");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('reloads after a score is posted', async () => {
    renderUsual();
    expect(await screen.findByTestId('you-vs-usual-map-tap')).toBeInTheDocument();
    global.fetch.mockClear();
    window.dispatchEvent(new Event(SCORE_POSTED));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
  });
});
