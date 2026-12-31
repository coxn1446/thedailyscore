import React from 'react';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import BoardGlance from '../components/Home/BoardGlance';
import { fileGuestScore } from '../helpers/guestCache';
import { SCORE_POSTED } from '../helpers/scoreHelpers';
import rootReducer from '../store/rootReducer';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const leader = (overrides = {}) => ({
  user_id: 1,
  score_id: 10,
  handle: 'rangerpfe',
  display_name: 'Ranger',
  portrait_url: null,
  rank: 1,
  score: 400,
  guesses: null,
  solved: true,
  best: null,
  average: null,
  total: null,
  layout: 'score',
  snippet: '🦐',
  mine: false,
  ...overrides,
});

const glancePayload = {
  games: [{ slug: 'wordle', name: 'Wordle' }, { slug: 'krillion', name: 'Krillion' }],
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
          today: [
            leader({
              user_id: 9,
              handle: 'ace',
              display_name: 'Ace',
              score: null,
              guesses: 2,
              snippet: '',
              rank: 1,
            }),
            leader({
              user_id: 8,
              handle: 'bee',
              display_name: 'Bee',
              score: null,
              guesses: 3,
              snippet: '',
              rank: 2,
            }),
            leader({
              user_id: 7,
              handle: 'cee',
              display_name: 'Cee',
              score: null,
              guesses: 4,
              snippet: '',
              rank: 3,
            }),
          ],
          week: [
            leader({
              user_id: 4,
              handle: 'ada',
              display_name: 'Ada',
              score: null,
              guesses: 2,
              snippet: '',
              rank: 1,
              mine: true,
            }),
          ],
          all: [],
        },
        mine: {
          today: leader({
            user_id: 4,
            handle: 'ada',
            display_name: 'Ada',
            rank: 7,
            score: null,
            guesses: 5,
            snippet: '',
            mine: true,
          }),
          week: leader({
            user_id: 4,
            handle: 'ada',
            display_name: 'Ada',
            rank: 1,
            score: null,
            guesses: 2,
            snippet: '',
            mine: true,
          }),
          all: null,
        },
      },
      friends: {
        ranks: { today: 1, week: 2, all: 4 },
        players: { today: 2, week: 3, all: 4 },
        leaders: {
          today: [
            leader({
              user_id: 4,
              handle: 'ada',
              display_name: 'Ada',
              rank: 1,
              score: null,
              guesses: 5,
              snippet: '',
              mine: true,
            }),
          ],
          week: [],
          all: [],
        },
        mine: {
          today: leader({
            user_id: 4,
            handle: 'ada',
            display_name: 'Ada',
            rank: 1,
            score: null,
            guesses: 5,
            snippet: '',
            mine: true,
          }),
          week: null,
          all: null,
        },
      },
    },
    {
      slug: 'krillion',
      name: 'Krillion',
      rank_basis: 'score',
      guess_cap: null,
      players: { today: 5, week: 18, all: 90 },
      global_rank: { today: null, week: 6, all: 11 },
      friends_rank: { today: null, week: 1, all: 3 },
      global: {
        ranks: { today: null, week: 6, all: 11 },
        players: { today: 5, week: 18, all: 90 },
        leaders: {
          today: [leader()],
          week: [],
          all: [],
        },
        mine: { today: null, week: null, all: null },
      },
      friends: {
        ranks: { today: null, week: 1, all: 3 },
        players: { today: 1, week: 2, all: 3 },
        leaders: { today: [], week: [], all: [] },
        mine: { today: null, week: null, all: null },
      },
    },
  ],
};

const GlanceHarness = ({ initialScope = 'global', onScopeChange }) => {
  const [scope, setScope] = React.useState(initialScope);
  return (
    <BoardGlance
      scope={scope}
      onScopeChange={(next) => {
        onScopeChange?.(next);
        setScope(next);
      }}
    />
  );
};

const renderGlance = (user = { user_id: 4, handle: 'ada' }, props = {}) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        user,
        isAuthenticated: Boolean(user),
        isLoading: false,
      },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <GlanceHarness {...props} />
      </MemoryRouter>
    </Provider>
  );
};

const setDesktop = (on) => {
  window.matchMedia.mockImplementation((query) => ({
    matches: on && query.includes('min-width: 1024px'),
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
};

describe('BoardGlance', () => {
  beforeEach(() => {
    setDesktop(false);
    toast.error.mockClear();
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => glancePayload };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
  });

  test('shows a mobile card carousel with a centered scope switch', async () => {
    const user = userEvent.setup();
    renderGlance();
    const carousel = await screen.findByTestId('board-glance-carousel');
    expect(carousel).toHaveClass('w-full', 'min-w-0', 'overflow-x-auto', 'overflow-y-hidden', 'overscroll-x-contain');
    expect(screen.queryByTestId('board-glance-table')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Time period' })).not.toBeInTheDocument();
    const scope = screen.getByRole('navigation', { name: 'Board scope' });
    expect(scope.parentElement).toHaveClass('justify-center');
    expect(within(carousel).getByRole('link', { name: /Ace/ })).toHaveAttribute('href', '/post/10');
    expect(within(carousel).getByText('2/6')).toBeInTheDocument();
    expect(within(carousel).getByText('7.')).toBeInTheDocument();
    expect(within(carousel).getByRole('link', { name: /You/ })).toBeInTheDocument();
    expect(within(carousel).getByText('5/6')).toBeInTheDocument();
    const cards = within(carousel).getAllByRole('article');
    expect(cards[0]).toHaveTextContent('Wordle');
    expect(cards[1]).toHaveTextContent('Krillion');

    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(within(carousel).getByRole('link', { name: 'Wordle' })).toHaveAttribute(
      'href',
      '/board?game=wordle&period=today&scope=friends'
    );
  });

  test('pins a posted game to the front of the carousel', async () => {
    renderGlance();
    const carousel = await screen.findByTestId('board-glance-carousel');
    expect(within(carousel).getAllByRole('article')[0]).toHaveTextContent('Wordle');

    window.dispatchEvent(new CustomEvent(SCORE_POSTED, { detail: { slug: 'krillion' } }));
    await waitFor(() => {
      expect(within(screen.getByTestId('board-glance-carousel')).getAllByRole('article')[0])
        .toHaveTextContent('Krillion');
    });
  });

  test('shows desktop cards for today with a centered scope switch', async () => {
    setDesktop(true);
    const user = userEvent.setup();
    renderGlance();
    const cards = await screen.findByTestId('board-glance-cards');
    expect(cards).toHaveClass('overflow-x-auto', 'snap-x', 'snap-mandatory');
    expect(cards.firstElementChild).toHaveClass('w-1/3', 'flex-col');
    expect(screen.queryByRole('navigation', { name: 'Time period' })).not.toBeInTheDocument();
    const scope = screen.getByRole('navigation', { name: 'Board scope' });
    expect(scope.parentElement).toHaveClass('justify-center');
    expect(within(cards).getByRole('link', { name: /Ace/ })).toHaveAttribute('href', '/post/10');
    expect(within(cards).getByText('2/6')).toBeInTheDocument();
    expect(within(cards).getByText('400')).toBeInTheDocument();
    expect(within(cards).queryByText('🦐')).not.toBeInTheDocument();
    expect(within(cards).getByText('2.')).toBeInTheDocument();
    expect(within(cards).getAllByText('1.').length).toBeGreaterThan(0);
    expect(within(cards).queryByText('1st')).not.toBeInTheDocument();
    expect(within(cards).getByText('7.')).toBeInTheDocument();
    expect(within(cards).getByRole('link', { name: /You/ })).toHaveAttribute('href', '/post/10');
    expect(within(cards).getByText('5/6')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(within(cards).getByRole('link', { name: 'Wordle' })).toHaveAttribute(
      'href',
      '/board?game=wordle&period=today&scope=friends'
    );
  });

  test('reports a friends scope change to the parent', async () => {
    const user = userEvent.setup();
    const onScopeChange = jest.fn();
    renderGlance(null, { onScopeChange });
    await screen.findByTestId('board-glance-carousel');
    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(onScopeChange).toHaveBeenCalledWith('friends');
  });

  test('highlights your podium row in metal and leaves off-podium You plain', async () => {
    const user = userEvent.setup();
    setDesktop(true);
    renderGlance();
    const cards = await screen.findByTestId('board-glance-cards');
    const wordle = within(cards).getAllByRole('article').find((node) => node.textContent.includes('Wordle'));
    const offPodiumYou = within(wordle).getByText('7.').closest('div.mt-auto');
    expect(offPodiumYou).not.toHaveClass('bg-inset');
    expect(offPodiumYou?.className || '').not.toMatch(/bg-trophy-/);

    await user.click(screen.getByRole('button', { name: 'Friends' }));
    const friendsWordle = within(cards).getAllByRole('article').find((node) => node.textContent.includes('Wordle'));
    const first = within(friendsWordle).getByRole('link', { name: /You/ });
    expect(first.className).toMatch(/bg-trophy-gold/);
  });

  test('shows a guest You row on this device without a public post link', async () => {
    setDesktop(true);
    fileGuestScore('Wordle 1,926 3/6', {
      game: {
        slug: 'wordle',
        name: 'Wordle',
        rank_basis: 'guesses',
        sort_direction: 'lower',
        guess_cap: 6,
      },
      puzzle_number: 1926,
      score: null,
      guesses: 1,
      solved: true,
      played_on: new Intl.DateTimeFormat('en-CA').format(new Date()),
      snippet: '',
    });
    renderGlance(null);
    const cards = await screen.findByTestId('board-glance-cards');
    expect(within(cards).getByRole('link', { name: 'You' })).toHaveAttribute('href', '/profile');
  });

  test('switches the Songless card between the podium and a genre', async () => {
    setDesktop(true);
    const user = userEvent.setup();
    const songlessLeaders = (score) => ({
      ranks: { today: 4, week: null, all: null },
      players: { today: 2, week: 0, all: 0 },
      leaders: {
        today: [leader({
          user_id: 3,
          score_id: 30,
          handle: 'ada',
          display_name: 'Ada',
          score,
          snippet: '',
          rank: 1,
        })],
        week: [],
        all: [],
      },
      mine: { today: null, week: null, all: null },
    });
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            rows: [{
              slug: 'songless',
              name: 'Songless',
              rank_basis: 'score',
              guess_cap: null,
              enabled: true,
              players: { today: 2, week: 0, all: 0 },
              global_rank: { today: 4, week: null, all: null },
              global: songlessLeaders(24),
              friends: null,
              boards: {
                all: { global: songlessLeaders(24), friends: null },
                pop: { global: songlessLeaders(2), friends: null },
              },
            }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    renderGlance();
    const cards = await screen.findByTestId('board-glance-cards');
    const card = within(cards).getByRole('article');
    expect(within(card).getByRole('navigation', { name: 'Songless category' })).toHaveClass('overflow-x-auto');
    expect(within(card).getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(card).getByRole('link', { name: 'Songless' })).toHaveAttribute(
      'href',
      '/board?game=songless&period=today&category=all'
    );
    expect(within(card).getByText('24')).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Pop' }));
    expect(within(card).getByRole('button', { name: 'Pop' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(card).getByRole('link', { name: 'Songless' })).toHaveAttribute(
      'href',
      '/board?game=songless&period=today&category=pop'
    );
    expect(within(card).getByText('2s')).toBeInTheDocument();
    expect(within(card).queryByText('24')).not.toBeInTheDocument();
  });

  test('copies the top three plus the reader, including the share text', async () => {
    const user = userEvent.setup();
    const writeText = jest.fn(() => Promise.resolve());
    document.execCommand = jest.fn(() => false);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    renderGlance();
    const carousel = await screen.findByTestId('board-glance-carousel');
    await user.click(within(carousel).getByRole('button', { name: 'Copy Wordle' }));
    const wordle = writeText.mock.calls.at(-1)[0];
    expect(wordle).toContain('1st Ace (@ace)');
    expect(wordle).toContain('2/6');
    expect(wordle).toContain('3rd Cee (@cee)');
    expect(wordle).toContain('7th Ada (@ada)');
    expect(wordle).toContain('5/6');
    expect(wordle.match(/Ada \(@ada\)/g)).toHaveLength(1);
    await user.click(within(carousel).getByRole('button', { name: 'Copy Krillion' }));
    expect(writeText.mock.calls.at(-1)[0]).toContain('🦐');
  });

  test('puts tied leaders on the same glance line', async () => {
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            rows: [{
              ...glancePayload.rows[1],
              global: {
                ...glancePayload.rows[1].global,
                leaders: {
                  today: [
                    leader({ user_id: 8, handle: 'bea', display_name: 'Bea', rank: 1, score: 400, score_id: 21 }),
                    leader({ user_id: 9, handle: 'cam', display_name: 'Cam', rank: 1, score: 400, score_id: 22 }),
                    leader({ user_id: 7, handle: 'dee', display_name: 'Dee', rank: 3, score: 200, score_id: 23 }),
                  ],
                  week: [],
                  all: [],
                },
              },
            }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    renderGlance();
    const carousel = await screen.findByTestId('board-glance-carousel');
    const card = within(carousel).getByRole('article');
    expect(within(card).getByText('1.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Bea' })).toHaveAttribute('href', '/post/21');
    expect(within(card).getByRole('link', { name: 'Cam' })).toHaveAttribute('href', '/post/22');
    expect(within(card).queryByText('Bea')).not.toBeInTheDocument();
    expect(within(card).queryByText('Cam')).not.toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /Dee/ })).toBeInTheDocument();
    expect(within(card).getByText('3.')).toBeInTheDocument();
    expect(within(card).queryByText('2.')).not.toBeInTheDocument();
  });

  test('hides a game the reader turned off', async () => {
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            rows: [{ ...glancePayload.rows[0], slug: 'wordle', name: 'Wordle', enabled: false }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    renderGlance();
    expect(await screen.findByText('No games on.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Wordle/ })).not.toBeInTheDocument();
  });
});
