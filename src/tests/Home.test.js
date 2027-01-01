import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import Home from '../routes/Home';
import { clearGuest } from '../helpers/guestCache';
import rootReducer from '../store/rootReducer';
import { visitClear, visitWrite } from '../utils/visitCache';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const krillionPaste = 'Krillion #74 🦐\n355';
const reader = { user_id: 4, handle: 'ada', needs_handle: false };

const previewPayload = {
  game: {
    game_id: 2,
    slug: 'krillion',
    name: 'Krillion',
    rank_basis: 'score',
    board: 'daily',
    sort_direction: 'higher',
  },
  puzzle_number: 74,
  score: 355,
  guesses: null,
  solved: true,
  snippet: '🐟🫧🏮',
  groups: [
    { group_id: 11, name: 'Monday desk' },
    { group_id: 10, name: 'Sunday desk' },
  ],
};

const postedPayload = {
  ...previewPayload,
  groups: [
    { group_id: 11, name: 'Monday desk', rank: 2 },
    { group_id: 10, name: 'Sunday desk', rank: 1 },
  ],
};

const gameHrefs = (nav) => [...nav.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')]);

const renderHome = (user = null) => {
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
        <Home />
      </MemoryRouter>
    </Provider>
  );
};

const emptyGlance = { games: [], rows: [] };

describe('Home paste desk', () => {
  beforeEach(() => {
    const { Capacitor } = require('@capacitor/core');
    Capacitor.isNativePlatform.mockReturnValue(false);
    Capacitor.getPlatform.mockReturnValue('web');
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => emptyGlance };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    toast.success.mockClear();
    toast.error.mockClear();
    visitClear();
  });

  test('posts a pasted score in one tap and offers a caption', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/scores/preview')) {
        return { ok: true, json: async () => previewPayload };
      }
      return { ok: true, json: async () => postedPayload };
    });

    renderHome(reader);
    expect(screen.getByRole('heading', { name: 'What did you play today?' })).toBeInTheDocument();
    expect(screen.getByLabelText('Result')).toHaveAttribute(
      'placeholder',
      'copy and paste your score from any daily game here.'
    );
    expect(screen.queryByText(/Log today's result/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/We'll take care of the rest/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Post' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add caption' })).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Result'));
    await user.paste(krillionPaste);
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
    expect(screen.queryByText('🐟🫧🏮')).not.toBeInTheDocument();
    const postButton = screen.getByRole('button', { name: 'Post' });
    const captionButton = screen.getByRole('button', { name: 'Add caption' });
    const rowButtons = [...postButton.parentElement.querySelectorAll('button')].map((node) => node.textContent);
    expect(rowButtons).toEqual(['Play', 'Add caption', 'Post']);
    expect(captionButton.nextElementSibling).toBe(postButton);
    expect(screen.queryByLabelText('Caption')).not.toBeInTheDocument();

    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Saved');
    });
    expect(screen.queryByRole('button', { name: 'Paste another' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Result')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    const posts = global.fetch.mock.calls.filter((call) => String(call[0]) === '/api/scores' && call[1]?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0][1].body).groups).toEqual([]);
    expect(JSON.parse(posts[0][1].body).caption).toBeUndefined();

    await user.click(screen.getByLabelText('Result'));
    await user.paste(krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Add caption' }));
    expect(screen.getByLabelText('Caption')).toHaveFocus();
    await user.clear(screen.getByLabelText('Result'));
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Caption')).not.toBeInTheDocument();
  });

  test('posts a caption typed before posting', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/scores/preview')) {
        return { ok: true, json: async () => previewPayload };
      }
      return { ok: true, json: async () => postedPayload };
    });

    renderHome(reader);
    await user.click(screen.getByLabelText('Result'));
    await user.paste(krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Add caption' }));
    const field = await screen.findByLabelText('Caption');
    expect(field).toHaveFocus();
    expect(screen.getByText('0/280')).toBeInTheDocument();
    await user.type(field, '  sharp  ');
    expect(screen.getByText('9/280')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Saved');
    });
    const post = global.fetch.mock.calls.find((call) => String(call[0]) === '/api/scores' && call[1]?.method === 'POST');
    expect(JSON.parse(post[1].body).caption).toBe('sharp');
  });

  test('inserts a friend mention while counting the caption', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/friends')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ friends: [{ user_id: 8, handle: 'bea', display_name: 'Bea' }] }),
        };
      }
      if (String(url).includes('/api/scores/preview')) {
        return { ok: true, status: 200, json: async () => previewPayload };
      }
      return { ok: true, status: 200, json: async () => ({ scores: [] }) };
    });
    renderHome(reader);
    await user.click(screen.getByLabelText('Result'));
    await user.paste(krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Add caption' }));
    const field = await screen.findByLabelText('Caption');
    await user.type(field, '@be');
    await user.click(await screen.findByRole('button', { name: /Bea/ }));
    expect(field).toHaveValue('@bea ');
    expect(screen.getByText('5/280')).toBeInTheDocument();
  });

  test('leaves a blank caption off the post', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/scores/preview')) {
        return { ok: true, json: async () => previewPayload };
      }
      return { ok: true, json: async () => postedPayload };
    });

    renderHome(reader);
    await user.click(screen.getByLabelText('Result'));
    await user.paste(krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Add caption' }));
    await user.type(await screen.findByLabelText('Caption'), '   ');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Saved');
    });
    const post = global.fetch.mock.calls.find((call) => String(call[0]) === '/api/scores' && call[1]?.method === 'POST');
    expect(JSON.parse(post[1].body).caption).toBeUndefined();
  });

  test('toasts a week best ahead of a plain save', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/scores/preview')) {
        return { ok: true, json: async () => previewPayload };
      }
      return { ok: true, json: async () => ({ ...postedPayload, personal: { best_week: true, best_all: false } }) };
    });

    renderHome(reader);
    await user.click(screen.getByLabelText('Result'));
    await user.paste(krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Best this week.');
    });
  });

  test('renews the session and posts', async () => {
    const user = userEvent.setup();
    let previews = 0;
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, status: 200, json: async () => ({ user: { user_id: 4, handle: 'ada' } }) };
      }
      if (String(url).includes('/preview')) {
        previews += 1;
        if (previews === 1) {
          return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
        }
        return { ok: true, status: 200, json: async () => previewPayload };
      }
      return { ok: true, status: 200, json: async () => ({ scores: [] }) };
    });

    renderHome({ user_id: 4, handle: 'ada', needs_handle: false });
    await user.type(screen.getByLabelText('Result'), 'Krillion');
    await user.click(screen.getByRole('button', { name: 'Post' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Result')).toHaveValue('');
    });
    expect(screen.queryByText('Not authenticated')).not.toBeInTheDocument();
    expect(previews).toBe(2);
  });

  test('restores a paste left in this tab', () => {
    sessionStorage.setItem('ds:pending-paste', krillionPaste);
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ scores: [] }) });
    renderHome({ user_id: 4, handle: 'ada' });
    expect(screen.getByLabelText('Result')).toHaveValue(krillionPaste);
    expect(screen.getByRole('button', { name: 'Add caption' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  });

  test('shows an error for an unrecognized paste and does not post', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/preview')) {
        return { ok: false, status: 400, json: async () => ({ error: 'Unrecognized result' }) };
      }
      return { ok: true, json: async () => postedPayload };
    });

    renderHome();
    await user.type(screen.getByLabelText('Result'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Post' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Game not recognized.');
    await user.click(screen.getByRole('button', { name: 'Submit a request for a new game?' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    toast.error.mockClear();
    await user.click(screen.getByRole('button', { name: 'Report a bug' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.getByRole('heading', { name: 'What did you play today?' })).toBeInTheDocument();
    await waitFor(() => {
      expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/preview'))).toBe(true);
    });
    expect(global.fetch.mock.calls.some((call) => String(call[0]) === '/api/scores')).toBe(false);
  });

  test('posts a personal score when there is no group', async () => {
    const user = userEvent.setup();
    const alone = {
      ...previewPayload,
      groups: [],
    };
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/preview')) return { ok: true, json: async () => alone };
      return { ok: true, json: async () => ({ ...alone, groups: [] }) };
    });

    renderHome(reader);
    await user.type(screen.getByLabelText('Result'), 'Krillion #74');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Result')).toHaveValue('');
    });
    expect(screen.queryByRole('button', { name: 'Paste another' })).not.toBeInTheDocument();
    const post = global.fetch.mock.calls.find((call) => String(call[0]) === '/api/scores' && call[1]?.method === 'POST');
    expect(JSON.parse(post[1].body).groups).toEqual([]);
  });

  test('shows today’s global rank on the posted score', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/preview')) return { ok: true, json: async () => previewPayload };
      if (String(url).includes('/api/scores/recap')) {
        return { ok: true, json: async () => ({ period: 'today', on: '2026-11-16', games: [{ slug: 'krillion', name: 'Krillion', line: '355', rank: 1 }] }) };
      }
      return { ok: true, json: async () => ({ ...postedPayload, global_rank: 1 }) };
    });

    renderHome(reader);
    await user.type(screen.getByLabelText('Result'), 'Krillion');
    expect(screen.queryByRole('button', { name: 'Select All' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Rank 1');
    });
    expect(toast.success).not.toHaveBeenCalledWith('Saved');
    expect(screen.getByLabelText('Result')).toHaveValue('');
    expect(screen.queryByText('Rank 1')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Share to Instagram' })).not.toBeInTheDocument();
  });

  test('opens the Instagram story inside the copy dialog on iOS', async () => {
    const { Capacitor } = require('@capacitor/core');
    Capacitor.isNativePlatform.mockReturnValue(true);
    Capacitor.getPlatform.mockReturnValue('ios');
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/scores/recap')) {
        return { ok: true, json: async () => ({ period: 'today', on: '2026-11-16', games: [{ slug: 'krillion', name: 'Krillion', line: '355', rank: 1 }] }) };
      }
      if (String(url).includes('/api/scores/today')) {
        return { ok: true, json: async () => ({ on: '2026-11-16', scores: [{ slug: 'krillion', name: 'Krillion', rank_basis: 'score', score: 355, solved: true }] }) };
      }
      return { ok: true, json: async () => ({ scores: [] }) };
    });
    renderHome(reader);
    expect(screen.queryByRole('button', { name: 'Share to Instagram' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy' })).not.toHaveClass('bg-module'));
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    const dialog = await screen.findByRole('dialog', { name: 'Copy Today’s Scores' });
    const share = within(dialog).getByRole('button', { name: 'Share to Instagram' });
    expect(share.querySelector('img')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Day' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Week' })).not.toBeInTheDocument();
    expect(within(dialog).queryByText('thedailyscore.site')).not.toBeInTheDocument();
    await user.click(share);
    expect(within(dialog).getByRole('button', { name: 'Day' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByRole('button', { name: 'Night' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Week' })).toBeInTheDocument();
    expect(within(dialog).getByText('1080 × 1920')).toBeInTheDocument();
    expect(within(dialog).getByText('thedailyscore.site')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '← Back' }));
    expect(screen.queryByRole('dialog', { name: 'Copy Today’s Scores' })).not.toBeInTheDocument();
  });

  test('shows the paste form and opens games from the action button', async () => {
    const user = userEvent.setup();
    renderHome();
    expect(screen.getByRole('heading', { name: 'What did you play today?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toHaveClass('bg-module');
    expect(screen.getByRole('button', { name: 'Post' })).toHaveClass('bg-module');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(toast.error).toHaveBeenCalledWith('Nothing filed today.');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(toast.error).toHaveBeenCalledWith('Paste a result.');
    expect(screen.queryByRole('button', { name: 'Share to Instagram' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('gazette')).not.toBeInTheDocument();
    expect(screen.queryByText('Today on The Daily Score')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Games' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Play' }));
    const games = await screen.findByRole('navigation', { name: 'Games' });
    expect(document.body.contains(games)).toBe(true);
    expect(screen.getByTestId('desk-home').contains(games)).toBe(false);
    await waitFor(() => {
      expect(gameHrefs(games)).toEqual([
        ['Map Tap', 'https://maptap.gg'],
        ['Time Guesser', 'https://timeguessr.com'],
        ['Farflung', 'https://farflung.game'],
        ['World Warp', 'https://geographido.com/world-warp'],
        ['🌍Travle', 'https://travle.earth'],
        ['Globle', 'https://globle-game.com'],
        ['Flagle', 'https://www.flagle.io'],
        ['Wordle', 'https://www.nytimes.com/games/wordle/index.html'],
        ['Redactle', 'https://redactle.net'],
        ['Semantle', 'https://semantle.com'],
        ['Glyph', 'https://glyph.today/'],
        ['Size it Up', 'https://magnitudle.com/size-it-up'],
        ['Fermi', 'https://fermi.gg'],
        ['PaintSwirl', 'https://paintswirl.com'],
        ['Eraly', 'https://eraly.io'],
        ['Krillion', 'https://krillion.io'],
        ['Noillirk', 'https://playdaily.org/noillirk'],
        ['Krillion (NYC)', 'https://www.newyorkcillion.com/'],
        ['⛳Closest To The Pin', 'https://closest2thepin.app'],
        ['🏟️Scorillion', 'https://scorillion.io'],
        ['Deep Sleeper', 'https://sticktothemodel.com/games/deep-sleeper'],
        ['MedRare', 'https://medrare.io/'],
        ['Blird', 'https://app.academy.allaboutbirds.org/blird'],
        ['Songless', 'https://lessgames.com/songless'],
        ['CineNerdle', 'https://www.cinenerdle.app/'],
      ]);
      expect(within(games).getByText('Geography')).toBeInTheDocument();
      expect(within(games).getByText('Words')).toBeInTheDocument();
    });
  });

  test('opens a game from the menu in the in-app browser on iOS', async () => {
    const { Capacitor } = require('@capacitor/core');
    const { Browser } = require('@capacitor/browser');
    Capacitor.isNativePlatform.mockReturnValue(true);
    Capacitor.getPlatform.mockReturnValue('ios');
    Browser.open.mockClear();
    global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ scores: [] }) });
    const user = userEvent.setup();
    renderHome({ user_id: 4, handle: 'ada' });
    await user.click(screen.getByRole('button', { name: 'Play' }));
    await user.click(await screen.findByRole('link', { name: 'Krillion' }));
    expect(Browser.open).toHaveBeenCalledWith({ url: 'https://krillion.io/' });
  });

  test('keeps a deselected game off Home until the saved list arrives', async () => {
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/profile/games')) return pending;
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ scores: [] }) });
    });

    const user = userEvent.setup();
    renderHome({ user_id: 4, handle: 'ada' });
    expect(screen.queryByRole('link', { name: 'Wordle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Krillion' })).not.toBeInTheDocument();

    release({
      ok: true,
      status: 200,
      json: async () => ({
        games: [
          { slug: 'map-tap', enabled: true },
          { slug: 'krillion', enabled: true },
          { slug: 'size-it-up', enabled: true },
          { slug: 'wordle', enabled: false },
          { slug: 'redactle', enabled: true },
          { slug: 'time-guesser', enabled: true },
          { slug: 'semantle', enabled: true },
        ],
      }),
    });

    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(await screen.findByRole('link', { name: 'Krillion' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Wordle' })).not.toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem('ds:home-games'))).not.toContain('wordle');
  });

  test('draws the saved list immediately on the next visit', async () => {
    sessionStorage.setItem('ds:home-games', JSON.stringify(['krillion']));
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/profile/games')) return pending;
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ scores: [] }) });
    });

    const user = userEvent.setup();
    renderHome({ user_id: 4, handle: 'ada' });
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('link', { name: 'Krillion' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Wordle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Map Tap' })).not.toBeInTheDocument();

    release({
      ok: true,
      status: 200,
      json: async () => ({
        games: [
          { slug: 'krillion', enabled: true },
          { slug: 'wordle', enabled: false },
        ],
      }),
    });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Krillion' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: 'Wordle' })).not.toBeInTheDocument();
  });

  test('copies today’s filed scores when the clipboard API is missing', async () => {
    const user = userEvent.setup();
    let copied = '';
    document.execCommand = jest.fn(() => {
      const area = document.querySelector('textarea[aria-hidden="true"]');
      copied = area ? area.value : copied;
      return true;
    });
    delete navigator.clipboard;
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        on: '2026-09-30',
        scores: [
          { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guesses: 3, solved: true, score: null },
          { slug: 'krillion', name: 'Krillion', rank_basis: 'score', score: 355, solved: true },
        ],
      }),
    });

    const view = renderHome(reader);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy' })).not.toHaveClass('bg-module'));
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    const dialog = await screen.findByRole('dialog', { name: 'Copy Today’s Scores' });
    expect(within(dialog).queryByRole('button', { name: 'Share to Instagram' })).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Instagram Story cards are available on the iOS app/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: /Krillion/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(copied).toBe(
        'The Daily Score | Sep 30, 2026\n\nWordle\n3/6\n\n.https://thedailyscore.site.'
      );
    });
    expect(toast.success).toHaveBeenCalledWith('Copied');
    expect(screen.queryByRole('dialog', { name: 'Copy Today’s Scores' })).not.toBeInTheDocument();

    document.execCommand = jest.fn(() => false);
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    const again = await screen.findByRole('dialog', { name: 'Copy Today’s Scores' });
    await user.click(within(again).getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Could not copy');
    });
    expect(screen.getByRole('dialog', { name: 'Copy Today’s Scores' })).toBeInTheDocument();

    document.execCommand = jest.fn(() => true);
    global.fetch.mockResolvedValue({ ok: true, json: async () => ({ on: '2026-09-30', scores: [] }) });
    view.unmount();
    renderHome(reader);
    await waitFor(() => {
      expect(global.fetch.mock.calls.filter((call) => String(call[0]).includes('/api/scores/today')).length).toBeGreaterThan(1);
    });
    const quiet = screen.getByRole('button', { name: 'Copy' });
    expect(quiet).toHaveClass('bg-module');
    await user.click(quiet);
    expect(toast.error).toHaveBeenCalledWith('Nothing filed today.');
    expect(document.execCommand).not.toHaveBeenCalled();
    delete document.execCommand;
  });

  test('uses one Global / Friends switch and keeps pull-to-refresh off', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url, options = {}) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => emptyGlance };
      }
      if (String(url).includes('/api/news')) {
        return { ok: true, status: 200, json: async () => ({ top: null, stories: [], scope: 'everyone' }) };
      }
      if (String(url) === '/api/profile' && options.method === 'PATCH') {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    renderHome({ user_id: 4, handle: 'ada' });
    expect(await screen.findByTestId('board-glance')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Board scope' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Feed scope' })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Friends' }));
    await waitFor(() => {
      expect(global.fetch.mock.calls.some((call) => (
        String(call[0]) === '/api/profile'
        && call[1]?.method === 'PATCH'
        && String(call[1]?.body || '').includes('"feed_scope":"friends"')
      ))).toBe(true);
    });
    expect(screen.getByRole('button', { name: 'Friends' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('opens Friends first when the account already saved that scope', async () => {
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => emptyGlance };
      }
      if (String(url).includes('/api/news')) {
        return { ok: true, status: 200, json: async () => ({ top: null, stories: [], scope: 'friends' }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    renderHome({ user_id: 4, handle: 'ada', feed_scope: 'friends' });
    expect(screen.getByRole('button', { name: 'Friends' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Global' })).toHaveAttribute('aria-pressed', 'false');
    await screen.findByTestId('board-glance');
    expect(screen.getByRole('button', { name: 'Friends' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('keeps Friends after a tap even if the first news load is still in flight', async () => {
    const user = userEvent.setup();
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch.mockImplementation(async (url, options = {}) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => emptyGlance };
      }
      if (String(url).includes('/api/news')) return pending;
      if (String(url) === '/api/profile' && options.method === 'PATCH') {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    renderHome({ user_id: 4, handle: 'ada' });
    expect(await screen.findByTestId('board-glance')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(screen.getByRole('button', { name: 'Friends' })).toHaveAttribute('aria-pressed', 'true');
    release({ ok: true, status: 200, json: async () => ({ top: null, stories: [], scope: 'everyone' }) });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Friends' })).toHaveAttribute('aria-pressed', 'true');
    });
  });

  test('paints a cached friends news edition only when that cache matches Friends', async () => {
    visitWrite(4, 'news', '', {
      top: { id: '9:personal_best', headline: 'Global only', score_id: 9, game: { slug: 'krillion', name: 'Krillion' } },
      stories: [],
    });
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => emptyGlance };
      }
      if (String(url).includes('/api/news')) {
        return { ok: true, status: 200, json: async () => ({ top: null, stories: [], scope: 'friends' }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    renderHome({ user_id: 4, handle: 'ada', feed_scope: 'friends' });
    expect(screen.queryByText('Global only')).not.toBeInTheDocument();
    await screen.findByTestId('board-glance');
    expect(screen.queryByText('Global only')).not.toBeInTheDocument();
  });

  test('pins the desk to the view', () => {
    renderHome();
    const scroller = screen.getByTestId('home-scroller');
    expect(scroller).toHaveClass('absolute', 'inset-0', 'overflow-x-hidden', 'overflow-y-auto', 'overscroll-y-contain');
    expect(scroller.parentElement).toHaveClass('relative', 'h-full', 'w-full', 'overflow-hidden');
  });

  test('asks guests to log in before friends scope', async () => {
    const user = userEvent.setup();
    renderHome();
    expect(await screen.findByTestId('board-glance')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Friends' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
  });

  test('keeps a guest caption on this device and off News', async () => {
    const user = userEvent.setup();
    clearGuest();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/preview')) {
        return { ok: true, json: async () => ({ ...previewPayload, played_on: '2026-11-19', groups: [] }) };
      }
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, json: async () => ({ games: [], rows: [] }) };
      }
      if (String(url).includes('/api/news')) {
        return { ok: true, json: async () => ({ top: null, stories: [], scope: 'everyone' }) };
      }
      return { ok: true, json: async () => ({ posts: [] }) };
    });
    renderHome();
    await user.type(screen.getByLabelText('Result'), krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Add caption' }));
    await user.type(await screen.findByLabelText('Caption'), 'On the shelf');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByTestId('news-desk')).toBeInTheDocument();
    expect(screen.getByTestId('news-desk')).toBeInTheDocument();
    expect(screen.getByTestId('streak-desk')).toBeInTheDocument();
    expect(screen.getByTestId('king-hill')).toBeInTheDocument();
    expect(screen.queryByTestId('you-vs-usual')).not.toBeInTheDocument();
    expect(screen.queryByTestId('longest-streaks')).not.toBeInTheDocument();
    expect(screen.getByTestId('just-played')).toBeInTheDocument();
    expect(screen.queryByText('On the shelf')).not.toBeInTheDocument();
    expect(global.fetch.mock.calls.some((call) => String(call[0]) === '/api/scores' && call[1]?.method === 'POST')).toBe(false);
    clearGuest();
  });

  test('places two regular stories in the desktop fold instead of a carousel', async () => {
    window.matchMedia.mockImplementation((query) => ({
      matches: String(query).includes('min-width: 1024px'),
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, status: 200, json: async () => emptyGlance };
      }
      if (String(url).includes('/api/news')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            scope: 'everyone',
            top: { id: '1:site_record', headline: 'Ada set the record', score_id: 1, game: { slug: 'krillion', name: 'Krillion' } },
            stories: [
              { id: '2:week_best', headline: 'Bea week best', score_id: 2, game: { slug: 'eraly', name: 'Eraly' } },
              { id: '3:streak_7', headline: 'Cam seven days', score_id: 3, game: { slug: 'map-tap', name: 'Map Tap' } },
              { id: '4:podium', headline: 'Dee podium', score_id: 4, game: { slug: 'wordle', name: 'Wordle' } },
              { id: '5:podium', headline: 'Eve podium', score_id: 5, game: { slug: 'fermi', name: 'Fermi' } },
              { id: '6:week_best', headline: 'Fay week best', score_id: 6, game: { slug: 'globle', name: 'Globle' } },
              { id: '7:streak_7', headline: 'Gus seven days', score_id: 7, game: { slug: 'travle', name: 'Travle' } },
              { id: '8:podium', headline: 'Hal podium', score_id: 8, game: { slug: 'glyph', name: 'Glyph' } },
              { id: '9:podium', headline: 'Ivy podium', score_id: 9, game: { slug: 'blird', name: 'Blird' } },
              { id: '10:podium', headline: 'Jan podium', score_id: 10, game: { slug: 'globle', name: 'Globle' } },
              { id: '11:podium', headline: 'Kit podium', score_id: 11, game: { slug: 'flagle', name: 'Flagle' } },
              { id: '12:podium', headline: 'Lou podium', score_id: 12, game: { slug: 'eraly', name: 'Eraly' } },
              { id: '13:podium', headline: 'Mel podium', score_id: 13, game: { slug: 'fermi', name: 'Fermi' } },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ posts: [] }) };
    });
    renderHome();
    expect(await screen.findByTestId('home-fold')).toHaveClass('grid-cols-2');
    expect(screen.queryByTestId('news-carousel')).not.toBeInTheDocument();
    expect(screen.getByTestId('news-lead')).toHaveClass('grid-cols-2');
    expect(screen.getByTestId('news-lead')).toHaveTextContent('Bea week best');
    expect(screen.getByTestId('news-lead')).toHaveTextContent('Cam seven days');
    expect(screen.getByTestId('news-above-streaks')).toHaveClass('grid-cols-2');
    expect(screen.getByTestId('news-above-streaks')).toHaveTextContent('Dee podium');
    expect(screen.getByTestId('news-above-streaks')).toHaveTextContent('Eve podium');
    expect(screen.getByTestId('news-below-usual')).toHaveClass('grid-cols-2');
    expect(screen.getByTestId('news-below-usual')).toHaveTextContent('Fay week best');
    expect(screen.getByTestId('news-below-usual')).toHaveTextContent('Gus seven days');
    expect(screen.getByTestId('news-below-streaks')).toHaveClass('grid-cols-2');
    expect(screen.getByTestId('news-below-streaks')).toHaveTextContent('Hal podium');
    expect(screen.getByTestId('news-below-streaks')).toHaveTextContent('Ivy podium');
    expect(screen.queryByText('Jan podium')).not.toBeInTheDocument();
    expect(screen.queryByText('Kit podium')).not.toBeInTheDocument();
    expect(screen.queryByText('Lou podium')).not.toBeInTheDocument();
    expect(screen.queryByText('Mel podium')).not.toBeInTheDocument();
    expect(screen.getByTestId('home-fold').firstElementChild).toContainElement(screen.getByTestId('news-desk'));
    window.matchMedia.mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
  });

  test('keeps a guest score on this device', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/preview')) {
        return { ok: true, json: async () => ({ ...previewPayload, played_on: '2026-11-19', groups: [] }) };
      }
      if (String(url).includes('/api/board/glance')) {
        return { ok: true, json: async () => ({ games: [], rows: [] }) };
      }
      return { ok: true, json: async () => ({ posts: [] }) };
    });
    renderHome();
    await user.type(screen.getByLabelText('Result'), krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Best all time.');
    });
    expect(global.fetch.mock.calls.some((call) => String(call[0]) === '/api/scores' && call[1]?.method === 'POST')).toBe(false);
    expect(screen.getByTestId('board-glance')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Result'), krillionPaste);
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("you've already uploaded this score");
  });
});
