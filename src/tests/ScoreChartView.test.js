import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import ScoreChart from '../components/Profile/ScoreChart';
import rootReducer from '../store/rootReducer';

const signedInState = {
  auth: {
    user: {
      user_id: 4,
      display_name: 'Will',
      handle: 'will',
      timezone: 'America/New_York',
    },
    isAuthenticated: true,
    isLoading: false,
  },
};

const renderChart = (span = 'all') => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: signedInState,
  });
  return render(
    <Provider store={store}>
      <ScoreChart span={span} timeZone="America/New_York" />
    </Provider>
  );
};

describe('ScoreChart view', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.includes('/api/profile/games')) {
        return {
          ok: true,
          json: async () => ({
            games: [
              { slug: 'wordle', name: 'Wordle', enabled: true },
              { slug: 'krillion', name: 'Krillion', enabled: true },
            ],
          }),
        };
      }
      if (path.includes('/api/scores/archive')) {
        return {
          ok: true,
          json: async () => ({
            scores: [
              {
                score_id: 1,
                puzzle_number: 10,
                score: null,
                guesses: 3,
                solved: true,
                played_on: '2026-12-01',
                game: { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guess_cap: 6 },
              },
              {
                score_id: 2,
                puzzle_number: 11,
                score: null,
                guesses: 4,
                solved: true,
                played_on: '2026-12-02',
                game: { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guess_cap: 6 },
              },
              {
                score_id: 3,
                puzzle_number: 80,
                score: 210,
                guesses: null,
                solved: true,
                played_on: '2026-12-01',
                game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score' },
              },
              {
                score_id: 4,
                puzzle_number: 81,
                score: 240,
                guesses: null,
                solved: true,
                played_on: '2026-12-02',
                game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score' },
              },
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });
  });

  test('shows only the first ordered game and wraps the icon grid', async () => {
    const user = userEvent.setup();
    renderChart();
    const chart = await screen.findByRole('region', { name: 'Scores over time' });
    const wordle = within(chart).getByRole('button', { name: 'Wordle' });
    const krillion = within(chart).getByRole('button', { name: 'Krillion' });
    expect(wordle).toHaveAttribute('aria-pressed', 'true');
    expect(krillion).toHaveAttribute('aria-pressed', 'false');
    expect(within(chart).getByRole('list')).toHaveClass('flex-wrap');
    expect(within(chart).getByRole('list')).not.toHaveClass('overflow-x-auto');
    expect(within(chart).getByLabelText('Wordle 2026-12-01 3/6')).toBeInTheDocument();
    expect(within(chart).getByLabelText('Wordle 2026-12-01 3/6')).toHaveClass('fill-game-wordle');
    expect(chart.querySelector('polyline')).toHaveClass('stroke-game-wordle');
    expect(within(chart).queryByLabelText('Krillion 2026-12-01 210')).not.toBeInTheDocument();

    await user.click(krillion);
    expect(krillion).toHaveAttribute('aria-pressed', 'true');
    expect(within(chart).getByLabelText('Krillion 2026-12-01 210')).toBeInTheDocument();
  });
});
