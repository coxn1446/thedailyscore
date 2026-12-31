import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import toast from 'react-hot-toast';
import Board from '../routes/Board';
import { clearGuest, fileGuestScore, saveGuestGames } from '../helpers/guestCache';
import { SCORE_POSTED } from '../helpers/scoreHelpers';
import authReducer from '../store/auth.reducer';
import { visitClear } from '../utils/visitCache';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('../helpers/boardHelpers', () => ({
  ...jest.requireActual('../helpers/boardHelpers'),
  fetchBoard: jest.fn(),
  fetchBoardGlance: jest.fn(),
}));

jest.mock('../helpers/friendHelpers', () => ({
  fetchFriends: jest.fn(),
  requestFriend: jest.fn(),
  acceptFriend: jest.fn(),
  declineFriend: jest.fn(),
  removeFriend: jest.fn(),
  FRIENDS_EVENT: 'ds:friends',
}));

const { fetchBoard, fetchBoardGlance } = require('../helpers/boardHelpers');
const { fetchFriends } = require('../helpers/friendHelpers');

const glancePayload = {
  rows: [
    {
      slug: 'krillion',
      name: 'Krillion',
      rank_basis: 'score',
      players: { today: 5, week: 18, all: 90 },
      global_rank: { today: 2, week: null, all: null },
      friends_rank: { today: 1, week: null, all: null },
      global: {
        ranks: { today: 2, week: null, all: null },
        players: { today: 5, week: 18, all: 90 },
        leaders: {
          today: [{
            user_id: 8,
            score_id: 2,
            handle: 'bea',
            display_name: 'Bea',
            rank: 1,
            score: 400,
            layout: 'score',
            mine: false,
          }],
          week: [],
          all: [],
        },
        mine: { today: null, week: null, all: null },
      },
      friends: {
        ranks: { today: 1, week: null, all: null },
        players: { today: 2, week: 3, all: 4 },
        leaders: { today: [], week: [], all: [] },
        mine: { today: null, week: null, all: null },
      },
    },
  ],
};

const payload = {
  scope: 'global',
  games: [{ game_id: 2, slug: 'krillion', name: 'Krillion', rank_basis: 'score', board: 'daily' }],
  standings: [{ slug: 'krillion', daily_rank: 2, weekly_rank: null, all_time_rank: null }],
  board: {
    slug: 'krillion',
    name: 'Krillion',
    enabled: true,
    rank_basis: 'score',
    daily_entries: [
      {
        user_id: 4,
        score_id: 1,
        handle: 'ada',
        display_name: 'Ada',
        rank: 2,
        score: 355,
        mine: true,
        played_on: '2026-11-16',
        snippet: '',
      },
      {
        user_id: 8,
        score_id: 2,
        handle: 'bea',
        display_name: 'Bea',
        rank: 1,
        score: 400,
        mine: false,
        played_on: '2026-11-16',
        snippet: '',
      },
    ],
  },
};

const Where = () => {
  const location = useLocation();
  return <div data-testid="where">{`${location.pathname}${location.search}`}</div>;
};

const renderBoard = (user = { user_id: 4, handle: 'ada' }, entry = '/board') => {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: { user, isAuthenticated: Boolean(user?.user_id), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[entry]}>
        <Where />
        <Board />
      </MemoryRouter>
    </Provider>
  );
};

describe('Board', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    toast.error.mockClear();
    clearGuest();
    visitClear();
    fetchBoard.mockResolvedValue(payload);
    fetchBoardGlance.mockResolvedValue(glancePayload);
    fetchFriends.mockResolvedValue({ friends: [], incoming: [], outgoing: [] });
  });

  test('shows the overview table on the board route', async () => {
    renderBoard();
    const table = await screen.findByTestId('board-overview-table');
    expect(screen.queryByRole('heading', { name: 'Krillion' })).not.toBeInTheDocument();
    expect(table).toHaveTextContent('2nd/5');
    expect(table).toHaveTextContent('1st/2');
    expect(screen.queryByRole('columnheader', { name: 'Leader' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Bea' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Krillion' })).toHaveAttribute(
      'href',
      '/board?game=krillion&period=today'
    );
    expect(fetchBoard).not.toHaveBeenCalled();
  });

  test('shows the global board for a selected game', async () => {
    const user = userEvent.setup();
    renderBoard({ user_id: 4, handle: 'ada' }, '/board?game=krillion');
    expect(await screen.findByRole('heading', { name: 'Krillion' })).toBeInTheDocument();
    const games = screen.getByRole('navigation', { name: 'Games' });
    expect(games).toHaveClass('overflow-x-auto', 'touch-pan-x');
    expect(screen.getByRole('navigation', { name: 'Time period' })).toHaveClass('flex-nowrap', 'overflow-x-auto');
    expect(screen.getByRole('navigation', { name: 'Time period' })).not.toHaveClass('grid-cols-2');
    expect(screen.getByRole('heading', { name: 'Krillion' }).closest('.overflow-y-auto')).toHaveClass('touch-pan-y', 'overflow-x-hidden');
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
    expect(games).not.toHaveClass('flex');
    expect(games.querySelector('.w-max')).toBeTruthy();
    expect(games.closest('.overflow-y-auto')).toBeNull();
    expect(screen.getAllByText('2nd').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Global' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Add Friend' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Bea/ })[0]).toHaveAttribute('href', '/post/2');
    expect(screen.getByRole('link', { name: /400/ })).toHaveAttribute('href', '/post/2');
    expect(screen.getByRole('button', { name: 'Paste Score' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Paste Score' })).toHaveClass('bg-primary');
    expect(screen.getByRole('link', { name: 'Play Game' })).toHaveAttribute('href', 'https://krillion.io');
    expect(screen.getByRole('link', { name: 'Play Game' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Play Game' })).toHaveClass('border-primary');
    expect(screen.queryByRole('button', { name: 'Graphs' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(screen.getByRole('button', { name: 'Friends' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByPlaceholderText('handle')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Paste Score' }));
    expect(screen.getByRole('dialog', { name: 'Paste Score' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('copy and paste your score from any daily game here.')).toBeInTheDocument();
  });

  test('puts tied players on the same board line', async () => {
    fetchBoard.mockResolvedValue({
      ...payload,
      standings: [{ slug: 'krillion', daily_rank: 3, weekly_rank: null, all_time_rank: null }],
      board: {
        ...payload.board,
        daily_entries: [
          {
            user_id: 8,
            score_id: 2,
            handle: 'bea',
            display_name: 'Bea',
            rank: 1,
            score: 400,
            mine: false,
            played_on: '2026-11-16',
            snippet: '',
          },
          {
            user_id: 9,
            score_id: 3,
            handle: 'cam',
            display_name: 'Cam',
            rank: 1,
            score: 400,
            mine: false,
            played_on: '2026-11-16',
            snippet: '',
          },
          {
            user_id: 4,
            score_id: 1,
            handle: 'ada',
            display_name: 'Ada',
            rank: 3,
            score: 355,
            mine: true,
            played_on: '2026-11-16',
            snippet: '',
          },
        ],
      },
    });
    renderBoard({ user_id: 4, handle: 'ada' }, '/board?game=krillion');
    expect(await screen.findByRole('heading', { name: 'Krillion' })).toBeInTheDocument();
    const first = screen.getByText('1st').closest('li');
    expect(first).toHaveTextContent('Bea');
    expect(first).toHaveTextContent('Cam');
    expect(first).toHaveTextContent('400');
    expect(screen.getByRole('link', { name: /Ada/ }).closest('li')).toHaveTextContent('3rd');
    expect(screen.queryByText('2nd')).not.toBeInTheDocument();
  });

  test('opens a deselected game from its board route', async () => {
    saveGuestGames(['krillion']);
    fetchBoard.mockResolvedValue({
      ...payload,
      games: [
        { game_id: 2, slug: 'krillion', name: 'Krillion', rank_basis: 'score', board: 'daily' },
        { game_id: 4, slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', board: 'weekly' },
      ],
      standings: [
        { slug: 'krillion', daily_rank: 2, weekly_rank: null, all_time_rank: null },
        { slug: 'wordle', daily_rank: 1, weekly_rank: null, all_time_rank: null },
      ],
      board: {
        slug: 'wordle',
        name: 'Wordle',
        enabled: true,
        rank_basis: 'guesses',
        guess_cap: 6,
        daily_entries: [],
      },
    });
    renderBoard(null, '/board?game=wordle');
    expect(await screen.findByRole('heading', { name: 'Wordle' })).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/board?game=wordle');
    expect(screen.getByRole('button', { name: 'Wordle' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('toasts a guest who opens the friends board', async () => {
    const user = userEvent.setup();
    renderBoard(null, '/board?game=krillion');
    expect(await screen.findByRole('button', { name: 'Global' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.getByTestId('where')).toHaveTextContent('/board?game=krillion');
    expect(screen.getByRole('button', { name: 'Global' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('shows a guest score on this device board without a public post link', async () => {
    const today = new Intl.DateTimeFormat('en-CA').format(new Date());
    fetchBoard.mockResolvedValue({
      ...payload,
      board: {
        ...payload.board,
        daily_entries: payload.board.daily_entries.map((entry) => ({ ...entry, played_on: today })),
      },
    });
    fileGuestScore('Krillion #74\n500', {
      game: {
        slug: 'krillion',
        name: 'Krillion',
        rank_basis: 'score',
        sort_direction: 'higher',
      },
      puzzle_number: 74,
      score: 500,
      guesses: null,
      solved: true,
      played_on: today,
      snippet: '',
    });
    renderBoard(null, '/board?game=krillion');
    expect(await screen.findByRole('heading', { name: 'Krillion' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Guest' })[0]).toHaveAttribute('href', '/profile');
    expect(screen.queryByRole('link', { name: /500/ })).not.toBeInTheDocument();
    expect(screen.getByText('500')).toBeInTheDocument();
  });

  test('puts the all-time multiplier in the question mark', async () => {
    const user = userEvent.setup();
    fetchBoard.mockResolvedValue({
      ...payload,
      board: {
        ...payload.board,
        all_time_leaderboard: [
          {
            user_id: 8,
            score_id: 2,
            handle: 'bea',
            display_name: 'Bea',
            rank: 1,
            average: 100,
            multiplier: 40,
            weighted: 40,
            portrait_url: '/uploads/bea.png',
          },
        ],
      },
    });
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/board?game=krillion&period=all&view=board']}>
          <Board />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByRole('link', { name: 'Bea' })).toBeInTheDocument();
    expect(screen.queryByText('Multiplier')).not.toBeInTheDocument();
    expect(screen.queryByText('40%')).not.toBeInTheDocument();
    expect(document.querySelector('img.portrait')).toHaveClass('shrink-0');
    await user.click(screen.getByRole('button', { name: 'How this average is calculated' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Multiplier 40%');
  });

  test('loads the next all-time page', async () => {
    const user = userEvent.setup();
    fetchBoard
      .mockResolvedValueOnce({
        ...payload,
        has_more: true,
        all_time_offset: 0,
        board: {
          ...payload.board,
          all_time_scores: payload.board.daily_entries,
        },
      })
      .mockResolvedValueOnce({
        ...payload,
        has_more: false,
        all_time_offset: 100,
        board: {
          ...payload.board,
          all_time_scores: [{
            user_id: 9,
            score_id: 3,
            handle: 'cam',
            display_name: 'Cam',
            rank: 101,
            score: 12,
            mine: false,
            played_on: '2026-11-01',
            snippet: '',
          }],
        },
      });
    renderBoard({ user_id: 4, handle: 'ada' }, '/board?game=krillion&period=all');
    expect(await screen.findByRole('button', { name: 'Load more' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText(/Cam/)).toBeInTheDocument();
    expect(fetchBoard).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 100, game: 'krillion' }));
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  test('keeps loaded all-time pages when the board refreshes', async () => {
    const user = userEvent.setup();
    const firstPage = {
      ...payload,
      has_more: true,
      all_time_offset: 0,
      board: {
        ...payload.board,
        all_time_scores: payload.board.daily_entries,
      },
    };
    fetchBoard
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce({
        ...payload,
        has_more: false,
        all_time_offset: 100,
        board: {
          ...payload.board,
          all_time_scores: [{
            user_id: 9,
            score_id: 3,
            handle: 'cam',
            display_name: 'Cam',
            rank: 101,
            score: 12,
            mine: false,
            played_on: '2026-11-01',
            snippet: '',
          }],
        },
      })
      .mockResolvedValue(firstPage);
    renderBoard({ user_id: 4, handle: 'ada' }, '/board?game=krillion&period=all');
    expect(await screen.findByRole('button', { name: 'Load more' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText(/Cam/)).toBeInTheDocument();
    window.dispatchEvent(new Event(SCORE_POSTED));
    expect(await screen.findByText(/Cam/)).toBeInTheDocument();
    expect(fetchBoard).toHaveBeenLastCalledWith(expect.objectContaining({ game: 'krillion' }));
    expect(fetchBoard.mock.calls.at(-1)[0].offset).toBeUndefined();
  });

  test('shows the empty register for today', async () => {
    fetchBoard.mockResolvedValue({
      ...payload,
      board: {
        ...payload.board,
        daily_entries: [],
      },
    });
    renderBoard({ user_id: 4, handle: 'ada' }, '/board?game=krillion');
    expect(await screen.findByRole('heading', { name: 'Nothing filed today.' })).toBeInTheDocument();
  });

  test('keeps hint, songless, and custom filters on the route', async () => {
    const user = userEvent.setup();
    fetchBoard.mockResolvedValue({
      ...payload,
      games: [
        { game_id: 4, slug: 'redactle', name: 'Redactle', rank_basis: 'guesses', board: 'daily' },
        { game_id: 19, slug: 'songless', name: 'Songless', rank_basis: 'score', board: 'daily' },
      ],
      standings: [{ slug: 'redactle', daily_rank: 1, weekly_rank: null, all_time_rank: null }],
      board: {
        slug: 'redactle',
        name: 'Redactle',
        enabled: true,
        rank_basis: 'guesses',
        guess_cap: null,
        daily_entries: [],
      },
    });
    renderBoard({ user_id: 4, handle: 'ada' }, '/board?game=redactle&hints=none');
    expect(await screen.findByRole('heading', { name: 'Redactle' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Hints' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'With hints' }));
    expect(screen.getByTestId('where')).toHaveTextContent('hints=used');
    await user.click(screen.getByRole('button', { name: 'Custom' }));
    expect(screen.getByLabelText(/From/)).toBeInTheDocument();
    expect(screen.getByLabelText(/To/)).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('period=custom');
  });

  test('opens Play Game in the in-app browser on iOS', async () => {
    const { Capacitor } = require('@capacitor/core');
    const { Browser } = require('@capacitor/browser');
    Capacitor.isNativePlatform.mockReturnValue(true);
    Browser.open.mockClear();
    fetchBoard.mockResolvedValue(payload);
    const user = userEvent.setup();
    renderBoard({ user_id: 4, handle: 'ada' }, '/board?game=krillion');
    await user.click(await screen.findByRole('link', { name: 'Play Game' }));
    expect(Browser.open).toHaveBeenCalledWith({ url: 'https://krillion.io/' });
    Capacitor.isNativePlatform.mockReturnValue(false);
  });
});
