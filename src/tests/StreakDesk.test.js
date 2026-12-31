import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import StreakDesk from '../components/Home/StreakDesk';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

const hillPayload = {
  scope: 'everyone',
  today: '2026-12-29',
  kings: [
    {
      game: { slug: 'krillion', name: 'Krillion' },
      user: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null },
      days: 4,
      score_id: 11,
    },
  ],
};

const streakPayload = {
  scope: 'everyone',
  today: '2026-12-29',
  streaks: [
    {
      game: { slug: 'wordle', name: 'Wordle' },
      user: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
      days: 12,
    },
  ],
};

const renderDesk = () => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <StreakDesk />
      </MemoryRouter>
    </Provider>
  );
};

describe('StreakDesk', () => {
  beforeEach(() => {
    visitClear();
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/hill')) {
        return { ok: true, status: 200, json: async () => hillPayload };
      }
      if (String(url).includes('/api/streaks')) {
        return { ok: true, status: 200, json: async () => streakPayload };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
  });

  test('opens on King of the Hill and switches to Longest Streaks', async () => {
    const user = userEvent.setup();
    renderDesk();
    expect(screen.getByTestId('streak-desk')).toHaveClass('border', 'border-border-strong');
    expect(await screen.findByTestId('king-hill-krillion')).toHaveTextContent('You');
    expect(screen.queryByTestId('longest-streaks')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Longest Streaks' }));
    expect(await screen.findByTestId('longest-streaks-wordle-bea')).toHaveTextContent('Bea');
    expect(screen.getByTestId('longest-streaks-wordle-bea')).toHaveTextContent('12 days');
    expect(screen.queryByTestId('king-hill')).not.toBeInTheDocument();
  });
});
