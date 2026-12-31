import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import BoardOverview from '../components/Board/BoardOverview';
import rootReducer from '../store/rootReducer';

const leader = (overrides = {}) => ({
  user_id: 9,
  score_id: 10,
  handle: 'ace',
  display_name: 'Ace',
  portrait_url: null,
  rank: 1,
  score: null,
  guesses: 2,
  solved: true,
  layout: 'score',
  snippet: '',
  mine: false,
  ...overrides,
});

const glancePayload = {
  rows: [
    {
      slug: 'wordle',
      name: 'Wordle',
      rank_basis: 'guesses',
      guess_cap: 6,
      players: { today: 12, week: 40, all: 200 },
      global_rank: { today: 3, week: 8, all: 21 },
      friends_rank: { today: 1, week: 2, all: 4 },
      global: {
        ranks: { today: 3, week: 8, all: 21 },
        players: { today: 12, week: 40, all: 200 },
        leaders: {
          today: [leader()],
          week: [leader({ handle: 'ada', display_name: 'Ada', mine: true })],
          all: [],
        },
        mine: { today: null, week: null, all: null },
      },
      friends: {
        ranks: { today: 1, week: 2, all: 4 },
        players: { today: 2, week: 3, all: 4 },
        leaders: { today: [], week: [], all: [] },
        mine: { today: null, week: null, all: null },
      },
    },
  ],
};

const renderOverview = (period = 'today', onPeriod = jest.fn()) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        user: { user_id: 4, handle: 'ada' },
        isAuthenticated: true,
        isLoading: false,
      },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <BoardOverview period={period} onPeriod={onPeriod} />
      </MemoryRouter>
    </Provider>
  );
};

describe('BoardOverview', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => glancePayload };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
  });

  test('shows the game table with global and friends ranks', async () => {
    const onPeriod = jest.fn();
    const user = userEvent.setup();
    renderOverview('today', onPeriod);
    const table = await screen.findByTestId('board-overview-table');
    expect(within(table).queryByRole('columnheader', { name: 'Leader' })).not.toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Global' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Friends' })).toBeInTheDocument();
    expect(within(table).getByText('Words')).toBeInTheDocument();
    expect(within(table).queryByRole('link', { name: 'Ace' })).not.toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Wordle' })).toHaveAttribute(
      'href',
      '/board?game=wordle&period=today'
    );
    expect(within(table).getByText('3rd/12')).toBeInTheDocument();
    expect(within(table).getByText('1st/2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Today' })).toHaveClass('bg-primary');

    await user.click(screen.getByRole('button', { name: 'Week' }));
    expect(onPeriod).toHaveBeenCalledWith('week');
  });

  test('hides a game the reader turned off', async () => {
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            rows: [{ ...glancePayload.rows[0], enabled: false }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    renderOverview('today');
    expect(await screen.findByText('No games on.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Wordle' })).not.toBeInTheDocument();
  });

  test('paints the last overview before the next visit finishes loading', async () => {
    const first = renderOverview('today');
    expect(await screen.findByTestId('board-overview-table')).toBeInTheDocument();
    first.unmount();

    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        await gate;
        return { ok: true, status: 200, json: async () => glancePayload };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    renderOverview('today');
    expect(screen.getByTestId('board-overview-table')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wordle' })).toBeInTheDocument();
    release();
  });
});
