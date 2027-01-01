import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import Profile from '../routes/Profile';
import SettingsMenu from '../components/Profile/SettingsMenu';
import rootReducer from '../store/rootReducer';
import { SCORE_POSTED } from '../helpers/scoreHelpers';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    checkPermissions: jest.fn(async () => ({ receive: 'granted' })),
    requestPermissions: jest.fn(async () => ({ receive: 'granted' })),
    register: jest.fn(async () => {}),
    addListener: jest.fn(async () => ({ remove: jest.fn() })),
  },
}));

const signedInState = {
  auth: {
    user: {
      user_id: 4,
      display_name: 'Will',
      handle: 'will',
      email: 'will@example.com',
      timezone: 'America/New_York',
    },
    isAuthenticated: true,
    isLoading: false,
  },
};

const renderProfile = (preloadedState = signedInState) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState,
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <Profile />
      </MemoryRouter>
    </Provider>
  );
};

const renderSettings = (preloadedState = signedInState) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState,
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <SettingsMenu open onClose={() => {}} />
      </MemoryRouter>
    </Provider>
  );
};

describe('Profile bests', () => {
  beforeEach(() => {
    Capacitor.isNativePlatform.mockReturnValue(false);
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/friends')) {
        return { ok: true, json: async () => ({ friends: [], incoming: [], outgoing: [] }) };
      }
      if (String(url).includes('/api/profile')) {
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
              timezone: 'America/New_York',
            },
            stats: [
              {
                slug: 'krillion',
                name: 'Krillion',
                rank_basis: 'score',
                played: 4,
                best_score: 230,
                average_score: 180,
              },
              {
                slug: 'wordle',
                name: 'Wordle',
                rank_basis: 'guesses',
                played: 3,
                best_guesses: 2,
                average_guesses: 3.5,
              },
              {
                slug: 'redactle',
                name: 'Redactle',
                rank_basis: 'guesses',
                guess_cap: null,
                played: 2,
                best_guesses: 35,
                average_guesses: 55.5,
                gave_up: 1,
                average_duration_seconds: 319,
                average_hints: 2,
              },
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });
  });

  test('shows one stats grid for each game', async () => {
    const user = userEvent.setup();
    renderProfile();
    expect(await screen.findByText('230')).toBeInTheDocument();
    expect(screen.getByText('2/6')).toBeInTheDocument();
    expect(screen.getByText('35')).toBeInTheDocument();
    expect(screen.getByText('55.5')).toBeInTheDocument();
    expect(screen.queryByText('5m19s · 2 hints · 1 give-up')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Redactle details' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('5m19s · 2 hints · 1 give-up');
    expect(screen.queryByText('Guesses')).not.toBeInTheDocument();
    expect(screen.queryByText('Points')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All time' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Best Score')).toBeInTheDocument();
    expect(screen.getByText('Average Score')).toBeInTheDocument();
    expect(screen.getByText('Games Played')).toBeInTheDocument();
    expect(screen.queryByText('Day')).not.toBeInTheDocument();
    expect(screen.queryByText('Profile desk')).not.toBeInTheDocument();
    expect(screen.getByText('Krillion')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Unarchive' })).not.toBeInTheDocument();
  });

  test('reloads all-time marks after a score is posted', async () => {
    let profiles = 0;
    global.fetch = jest.fn(async (url) => {
      if (String(url).startsWith('/api/profile?')) {
        profiles += 1;
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
              timezone: 'America/New_York',
            },
            stats: [{
              slug: 'krillion',
              name: 'Krillion',
              rank_basis: 'score',
              played: profiles,
              best_score: profiles === 1 ? 230 : 400,
              average_score: 180,
            }],
          }),
        };
      }
      return { ok: true, json: async () => ({ scores: [] }) };
    });

    renderProfile();
    expect(await screen.findByText('230')).toBeInTheDocument();
    window.dispatchEvent(new Event(SCORE_POSTED));
    expect(await screen.findByText('400')).toBeInTheDocument();
    expect(screen.queryByText('230')).not.toBeInTheDocument();
  });

  test('unarchives a group from the profile', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/scores/bests')) {
        return { ok: true, json: async () => ({ games: [] }) };
      }
      if (String(url).includes('/api/groups/archived')) {
        return {
          ok: true,
          json: async () => ({ groups: [{ group_id: 3, name: 'Closed desk', role: 'curator' }] }),
        };
      }
      if (String(url).includes('/unarchive') && options.method === 'POST') {
        return { ok: true, json: async () => ({ group: { group_id: 3, archived: false } }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderProfile();
    expect(await screen.findByText('Closed desk')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Unarchive' }));
    await waitFor(() => {
      expect(screen.queryByText('Closed desk')).not.toBeInTheDocument();
    });
    const call = global.fetch.mock.calls.find((entry) => String(entry[0]).includes('/unarchive'));
    expect(call[0]).toBe('/api/groups/3/unarchive');
    expect(call[1].method).toBe('POST');
  });

  test('saves a new handle and auto dispatch', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/profile') && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: body.handle,
              email: 'will@example.com',
              timezone: 'America/New_York',
              dispatch_mode: body.dispatch_mode,
              remind_daily: true,
              alert_crown: true,
              alert_new_member: false,
            },
          }),
        };
      }
      if (String(url).includes('/api/profile')) {
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
              timezone: 'America/New_York',
              dispatch_mode: 'preview',
              remind_daily: true,
              alert_crown: true,
              alert_new_member: false,
            },
            stats: [
              { slug: 'krillion', name: 'Krillion', rank_basis: 'score', played: 2, average_score: 300 },
              { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', solved_count: 3, average_guesses: 4 },
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderProfile();
    expect(await screen.findByText('Best Score')).toBeInTheDocument();
    expect(screen.getByText('Games Played')).toBeInTheDocument();
    expect(screen.queryByText('Profile desk')).not.toBeInTheDocument();
    expect(screen.queryByText('Scores stay inside shared groups.')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Timezone')).not.toBeInTheDocument();
    expect(screen.queryByText('Notices')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit Profile' }));
    expect(screen.queryByRole('link', { name: 'Support' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    const handle = screen.getByLabelText('Handle');
    await user.clear(handle);
    await user.type(handle, 'william');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Saved');
    });
    const patch = global.fetch.mock.calls.find((entry) => entry[1]?.method === 'PATCH');
    expect(JSON.parse(patch[1].body)).toMatchObject({ handle: 'william' });
    expect(JSON.parse(patch[1].body).dispatch_mode).toBeUndefined();
  });

  test('stores a portrait when a file is chosen', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/uploads') && options.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({ media: { media_url: 'https://storage.googleapis.com/portraits/uploads/face.png' } }),
        };
      }
      if (String(url).includes('/api/profile') && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
              portrait_url: body.portrait_url,
            },
          }),
        };
      }
      if (String(url).includes('/api/profile')) {
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
              portrait_url: null,
            },
            stats: [],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Edit Profile' }));
    const file = new File(['img'], 'face.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Choose file'), file);

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Saved');
    });
    const upload = global.fetch.mock.calls.find((entry) => String(entry[0]).includes('/api/uploads'));
    expect(upload[1].method).toBe('POST');
    expect(upload[1].body).toBeInstanceOf(FormData);
    const patch = global.fetch.mock.calls.find((entry) => entry[1]?.method === 'PATCH');
    expect(JSON.parse(patch[1].body)).toMatchObject({
      portrait_url: 'https://storage.googleapis.com/portraits/uploads/face.png',
    });
    expect(document.querySelector('img[src="https://storage.googleapis.com/portraits/uploads/face.png"]')).toBeInTheDocument();
  });

  test('shows a bar while the portrait uploads', async () => {
    const user = userEvent.setup();
    let releaseUpload = () => {};
    const gate = new Promise((resolve) => {
      releaseUpload = resolve;
    });
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/uploads') && options.method === 'POST') {
        await gate;
        return {
          ok: true,
          status: 201,
          json: async () => ({ media: { media_url: 'https://storage.googleapis.com/portraits/uploads/face.png' } }),
        };
      }
      if (String(url).includes('/api/profile') && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
              portrait_url: body.portrait_url,
            },
          }),
        };
      }
      if (String(url).includes('/api/profile')) {
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
              portrait_url: null,
            },
            stats: [],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Edit Profile' }));
    await user.upload(screen.getByLabelText('Choose file'), new File(['img'], 'face.png', { type: 'image/png' }));
    expect(await screen.findByRole('progressbar', { name: 'Uploading' })).toBeInTheDocument();
    releaseUpload();
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Saved');
    });
    expect(screen.queryByRole('progressbar', { name: 'Uploading' })).not.toBeInTheDocument();
  });

  test('leaves the portrait unchanged when the upload fails', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/uploads') && options.method === 'POST') {
        return { ok: false, status: 500, json: async () => ({ error: 'Could not upload portrait' }) };
      }
      if (String(url).includes('/api/friends')) {
        return { ok: true, json: async () => ({ friends: [], incoming: [], outgoing: [] }) };
      }
      if (String(url).includes('/api/profile')) {
        return {
          ok: true,
          json: async () => ({
            user: {
              user_id: 4,
              display_name: 'Will',
              handle: 'will',
              email: 'will@example.com',
            },
            stats: [],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Edit Profile' }));
    await user.upload(screen.getByLabelText('Choose file'), new File(['img'], 'face.png', { type: 'image/png' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Could not upload portrait');
    });
    expect(global.fetch.mock.calls.some((entry) => entry[1]?.method === 'PATCH')).toBe(false);
    expect(document.querySelector('img')).not.toBeInTheDocument();
  });

  test('asks before deleting the account', async () => {
    const user = userEvent.setup();
    renderProfile();
    expect(await screen.findByRole('button', { name: 'Edit Profile' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    renderSettings();
    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument();
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    expect(settings).toHaveClass('max-h-full', 'overflow-hidden');
    expect(settings.parentElement.className).toContain('safe-area-inset-top');
    expect(settings.parentElement.className).toContain('safe-area-inset-bottom');
    expect(settings.querySelector('.overflow-y-auto')).toHaveClass('flex-1', 'overflow-y-auto');
    await user.click(screen.getByRole('button', { name: 'Delete Profile' }));
    expect(screen.getByRole('dialog', { name: 'Delete account' })).toHaveTextContent('permanent and cannot be reversed');
    expect(screen.getByText('The Daily Score')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Delete account' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
  });

  test('lists a filed score in the game archive and can delete it', async () => {
    const user = userEvent.setup();
    let archived = [
      {
        score_id: 9,
        puzzle_number: 80,
        score: 210,
        guesses: null,
        solved: true,
        logged_at: '2026-09-27T15:00:00.000Z',
        game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score' },
        groups: [{ group_id: 4, name: 'Monday desk' }],
        options: [{ group_id: 4, name: 'Monday desk' }],
      },
    ];
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/scores/archive')) {
        return {
          ok: true,
          json: async () => ({ scores: archived }),
        };
      }
      if (String(url) === '/api/scores/9/groups' && options.method === 'PATCH') {
        return { ok: true, json: async () => ({ score_id: 9, groups: [] }) };
      }
      if (String(url) === '/api/scores/9' && options.method === 'DELETE') {
        archived = [];
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderProfile();
    expect(await screen.findByText('Games')).toBeInTheDocument();
    expect(await screen.findByText('210')).toBeInTheDocument();
    expect(screen.getAllByText('Krillion').length).toBeGreaterThan(0);
    expect(screen.queryByRole('checkbox', { name: 'Monday desk' })).not.toBeInTheDocument();
    const archiveSort = screen.getByRole('navigation', { name: 'Archive sort' });
    const archiveGames = screen.getByRole('navigation', { name: 'Archive game' });
    expect(archiveGames).toHaveClass('flex-wrap');
    expect(archiveGames).not.toHaveClass('overflow-x-auto');
    await user.click(within(archiveSort).getByRole('button', { name: 'Oldest' }));
    expect(within(archiveSort).getByRole('button', { name: 'Oldest' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(archiveSort).getByRole('button', { name: 'Best' }));
    expect(within(archiveSort).getByRole('button', { name: 'Best' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(archiveSort).getByRole('button', { name: 'Worst' })).toBeInTheDocument();
    expect(within(archiveSort).queryByRole('button', { name: 'Result' })).not.toBeInTheDocument();
    await user.click(within(archiveGames).getByRole('button', { name: 'Krillion' }));
    expect(within(archiveGames).getByRole('button', { name: 'Krillion' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog', { name: 'Delete score' })).toHaveTextContent('The Daily Score');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('210')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete score' }));
    await waitFor(() => {
      expect(screen.queryByText('210')).not.toBeInTheDocument();
    });
  });

  test('shows featured trophies on the case and groups the rest', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/profile/games') || String(url).includes('/api/friends') || String(url).includes('/api/scores')) {
        return { ok: true, json: async () => ({ games: [], friends: [], incoming: [], outgoing: [], scores: [] }) };
      }
      if (String(url).includes('/api/profile')) {
        return {
          ok: true,
          json: async () => ({
            user: { user_id: 4, display_name: 'Will', handle: 'will' },
            stats: [],
            trophies: [
              { trophy_id: 'day_games_bronze', title: 'Bronze Games in a Day', award_count: 2 },
              { trophy_id: 'podium_gold', title: 'Gold Podium · Wordle', game_name: 'Wordle', game_slug: 'wordle', game_id: 1, award_count: 3 },
              { trophy_id: 'week_streak_7', title: 'Seven Straight', award_count: 1 },
              { trophy_id: 'filed_1', title: '1 Game Played', award_count: 1 },
              { trophy_id: 'filed_10', title: '10 Games Played', award_count: 1 },
              { trophy_id: 'game_filed_1', title: '1 Game · Krillion', game_name: 'Krillion', game_slug: 'krillion', game_id: 2, award_count: 1 },
              { trophy_id: 'game_filed_10', title: '10 Games · Krillion', game_name: 'Krillion', game_slug: 'krillion', game_id: 2, award_count: 1 },
              { trophy_id: 'new_high_gold', title: 'Gold New High · Krillion', game_name: 'Krillion', game_slug: 'krillion', game_id: 2, award_count: 1, awarded_at: '2026-12-06T00:00:00.000Z' },
              { trophy_id: 'new_high_bronze', title: 'Bronze New High · Krillion', game_name: 'Krillion', game_slug: 'krillion', game_id: 2, award_count: 1 },
              { trophy_id: 'first_filing', title: 'First Edition', award_count: 1 },
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderProfile();
    const marks = await screen.findByRole('navigation', { name: 'Marks' });
    expect(marks.firstElementChild).toHaveClass('items-start');
    expect(within(marks).getByRole('button', { name: 'Bronze Games in a Day' }).closest('div')).toHaveTextContent('2 wins');
    expect(within(marks).getByRole('button', { name: 'Seven Straight' }).closest('.w-16')).toHaveTextContent('1 win');
    expect(within(marks).getByRole('button', { name: '10 Games Played' }).closest('div')).not.toHaveTextContent('win');
    expect(within(marks).getByRole('button', { name: '10 Games Played' })).toBeInTheDocument();
    expect(within(marks).queryByRole('button', { name: '1 Game Played' })).not.toBeInTheDocument();
    expect(within(marks).getByRole('button', { name: '10 Games · Krillion' })).toBeInTheDocument();
    expect(within(marks).queryByRole('button', { name: '1 Game · Krillion' })).not.toBeInTheDocument();
    const podium = screen.getByRole('navigation', { name: 'Podium' });
    expect(podium.firstElementChild).toHaveClass('items-start');
    expect(within(podium).getByRole('button', { name: 'Gold Podium · Wordle' }).closest('div')).toHaveTextContent('3 wins');
    expect(screen.queryByRole('heading', { name: 'Games in a Day' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gold Podium' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All Trophies' }));
    const dialog = screen.getByRole('dialog', { name: 'Trophies' });
    expect(within(dialog).queryByRole('heading', { name: 'First Edition' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('heading', { name: 'Gold New High' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Krillion' })).toBeInTheDocument();
    const gold = within(dialog).getByRole('button', { name: 'Gold New High · Krillion' });
    const bronze = within(dialog).getByRole('button', { name: 'Bronze New High · Krillion' });
    expect(gold.closest('div')).toHaveTextContent('1 win');
    expect(within(dialog).getByRole('button', { name: '1 Game Played' }).closest('div')).not.toHaveTextContent('win');
    expect(within(dialog).getByRole('button', { name: 'First Edition' }).closest('div')).not.toHaveTextContent('win');
    expect(gold.closest('.overflow-x-auto')).toBe(bronze.closest('.overflow-x-auto'));
    expect(gold.closest('.overflow-x-auto').querySelector('.flex')).toHaveClass('items-start');
    const playedOnce = within(dialog).getByRole('button', { name: '1 Game Played' });
    const playedTen = within(dialog).getByRole('button', { name: '10 Games Played' });
    expect(playedOnce.closest('.overflow-x-auto')).toBe(playedTen.closest('.overflow-x-auto'));
    const gameOnce = within(dialog).getByRole('button', { name: '1 Game · Krillion' });
    const gameTen = within(dialog).getByRole('button', { name: '10 Games · Krillion' });
    expect(gameOnce.closest('.overflow-x-auto')).toBe(gameTen.closest('.overflow-x-auto'));
    expect(within(dialog).getByRole('heading', { name: 'Krillion' }).compareDocumentPosition(gameOnce) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(dialog).queryByText('2026-12-06')).not.toBeInTheDocument();
  });

  test('keeps notification toggles off the profile', async () => {
    renderProfile();
    expect(await screen.findByRole('button', { name: 'Edit Profile' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Daily reminder' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Crown' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New member' })).not.toBeInTheDocument();
  });

  test('opens Friends with an empty list', async () => {
    const user = userEvent.setup();
    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Friends (0)' }));
    expect(screen.getByRole('dialog', { name: 'Friends' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No friends yet.' })).toBeInTheDocument();
  });

  test('exports the caller csv', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/profile/export')) {
        return { ok: true, blob: async () => new Blob(['game\n']) };
      }
      if (String(url).includes('/api/profile')) {
        return { ok: true, json: async () => ({ user: null, stats: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });
    global.URL.createObjectURL = jest.fn(() => 'blob:scores');
    global.URL.revokeObjectURL = jest.fn();

    renderSettings();
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => {
      expect(global.fetch.mock.calls.some((entry) => String(entry[0]) === '/api/profile/export')).toBe(true);
    });
  });

  test('turns account notifications on from Settings', async () => {
    const user = userEvent.setup();
    Capacitor.isNativePlatform.mockReturnValue(true);
    PushNotifications.checkPermissions.mockResolvedValue({ receive: 'prompt' });
    PushNotifications.requestPermissions.mockResolvedValue({ receive: 'granted' });
    PushNotifications.register.mockResolvedValue();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (options.method === 'PATCH') {
        return { ok: true, json: async () => ({ user: { user_id: 4, notifications: true } }) };
      }
      return {
        ok: true,
        json: async () => ({
          user: { user_id: 4, display_name: 'Will', handle: 'will', notifications: false },
          stats: [],
        }),
      };
    });
    renderSettings({
      auth: {
        user: { user_id: 4, display_name: 'Will', handle: 'will', notifications: false },
        isAuthenticated: true,
        isLoading: false,
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Notifications' }));
    const toggle = await screen.findByRole('switch', { name: 'All Notifications' });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    await user.click(toggle);
    await waitFor(() => {
      expect(PushNotifications.requestPermissions).toHaveBeenCalled();
      const patch = global.fetch.mock.calls.find((entry) => entry[1]?.method === 'PATCH');
      expect(JSON.parse(patch[1].body)).toEqual({ notifications: true });
    });
    Capacitor.isNativePlatform.mockReturnValue(false);
  });

  test('opens notification types and saves Likes without changing the master switch', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (options.method === 'PATCH') {
        return { ok: true, json: async () => ({ user: { user_id: 4, notifications: true, alert_likes: false } }) };
      }
      return {
        ok: true,
        json: async () => ({
          user: { user_id: 4, display_name: 'Will', handle: 'will', notifications: true, alert_likes: true },
          stats: [],
        }),
      };
    });
    renderSettings({
      auth: {
        user: { user_id: 4, display_name: 'Will', handle: 'will', notifications: true, alert_likes: true },
        isAuthenticated: true,
        isLoading: false,
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Notifications' }));
    expect(await screen.findByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'All Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Likes' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Top stories' })).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Likes' }));
    await waitFor(() => {
      const patch = global.fetch.mock.calls.find((entry) => entry[1]?.method === 'PATCH');
      expect(JSON.parse(patch[1].body)).toEqual({ alert_likes: false });
    });
  });

  test('flips the type switches off when All Notifications turns off', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (options.method === 'PATCH') {
        return {
          ok: true,
          json: async () => ({
            user: { user_id: 4, display_name: 'Will', handle: 'will', notifications: false, alert_likes: true },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          user: { user_id: 4, display_name: 'Will', handle: 'will', notifications: true, alert_likes: true },
          stats: [],
        }),
      };
    });
    renderSettings({
      auth: {
        user: { user_id: 4, display_name: 'Will', handle: 'will', notifications: true, alert_likes: true },
        isAuthenticated: true,
        isLoading: false,
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Notifications' }));
    await user.click(await screen.findByRole('switch', { name: 'All Notifications' }));
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'All Notifications' })).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('switch', { name: 'Likes' })).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('switch', { name: 'Likes' })).toBeDisabled();
    });
  });

  test('saves night mode from Settings', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (options.method === 'PATCH') {
        return {
          ok: true,
          json: async () => ({
            user: { user_id: 4, display_name: 'Will', handle: 'will', night_mode: true },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          user: { user_id: 4, display_name: 'Will', handle: 'will', night_mode: false },
          stats: [],
        }),
      };
    });
    renderSettings({
      auth: {
        user: { user_id: 4, display_name: 'Will', handle: 'will', night_mode: false },
        isAuthenticated: true,
        isLoading: false,
      },
    });
    const toggle = await screen.findByRole('switch', { name: 'Night mode' });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    await user.click(toggle);
    await waitFor(() => {
      const patch = global.fetch.mock.calls.find((entry) => entry[1]?.method === 'PATCH');
      expect(JSON.parse(patch[1].body)).toEqual({ night_mode: true });
      expect(toggle).toHaveAttribute('aria-checked', 'true');
    });
  });

  test('leaves night mode off when the save fails', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (options.method === 'PATCH') {
        return { ok: false, status: 400, json: async () => ({ error: 'Could not save' }) };
      }
      return {
        ok: true,
        json: async () => ({
          user: { user_id: 4, display_name: 'Will', handle: 'will', night_mode: false },
          stats: [],
        }),
      };
    });
    renderSettings({
      auth: {
        user: { user_id: 4, display_name: 'Will', handle: 'will', night_mode: false },
        isAuthenticated: true,
        isLoading: false,
      },
    });
    const toggle = await screen.findByRole('switch', { name: 'Night mode' });
    await user.click(toggle);
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Could not save');
      expect(toggle).toHaveAttribute('aria-checked', 'false');
    });
  });

  test('keeps a guest profile on this device', async () => {
    const user = userEvent.setup();
    const guestState = { auth: { user: null, isAuthenticated: false, isLoading: false } };
    renderProfile(guestState);
    expect(await screen.findByRole('heading', { name: 'Guest' })).toBeInTheDocument();
    expect(document.querySelector('.portrait')).toHaveTextContent('G');
    expect(screen.getByRole('link', { name: 'Log In' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/register');
    expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
    renderSettings(guestState);
    expect(screen.queryByRole('switch', { name: 'Notifications' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Game Archive' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Night mode' }));
    expect(screen.getByRole('switch', { name: 'Night mode' })).toHaveAttribute('aria-checked', 'true');
    expect(global.fetch.mock.calls.some((call) => call[1]?.method === 'PATCH')).toBe(false);
  });

  test('uses an emoji display name as the missing portrait', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        user: { user_id: 42, handle: 'fmwilson', display_name: '🦙', portrait_url: null },
        stats: [],
        relation: { status: 'none' },
      }),
    }));
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/profile/fmwilson']}>
          <Routes>
            <Route path="/profile/:handle" element={<Profile />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByRole('heading', { name: '🦙' })).toBeInTheDocument();
    expect(document.querySelector('.portrait')).toHaveTextContent('🦙');
  });

  test('toasts a guest who tries to add a friend', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        user: { user_id: 8, handle: 'bea', display_name: 'Bea' },
        stats: [],
        relation: { status: 'none' },
      }),
    }));
    const Where = () => {
      const location = useLocation();
      return <div data-testid="where">{`${location.pathname}${location.search}`}</div>;
    };
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/profile/bea']}>
          <Where />
          <Routes>
            <Route path="/profile/:handle" element={<Profile />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    await user.click(await screen.findByRole('button', { name: 'Add Friend' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    await user.click(screen.getByRole('button', { name: 'Block' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.getByTestId('where')).toHaveTextContent('/profile/bea');
    expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/friends'))).toBe(false);
  });

  test('paints the last profile marks before the next visit finishes loading', async () => {
    const first = renderProfile();
    expect(await screen.findByText('Krillion')).toBeInTheDocument();
    first.unmount();

    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async (url) => {
      await gate;
      if (String(url).includes('/api/friends')) {
        return { ok: true, json: async () => ({ friends: [], incoming: [], outgoing: [] }) };
      }
      if (String(url).includes('/api/profile')) {
        return {
          ok: true,
          json: async () => ({
            user: signedInState.auth.user,
            stats: [{ slug: 'krillion', name: 'Krillion', rank_basis: 'score', played: 2, best_score: 230, average_score: 180 }],
          }),
        };
      }
      return { ok: true, json: async () => ({ scores: [], games: [] }) };
    });
    renderProfile();
    expect(screen.getByText('Krillion')).toBeInTheDocument();
    release();
  });

  test('shows Cancel request before the friend write returns', async () => {
    const user = userEvent.setup();
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url) === '/api/friends' && options.method === 'POST') {
        await gate;
        return { ok: true, status: 201, json: async () => ({ friendship_id: 12, status: 'pending' }) };
      }
      if (String(url).includes('/api/friends')) {
        return { ok: true, json: async () => ({ friends: [], incoming: [], outgoing: [] }) };
      }
      if (String(url).includes('/api/profile/player/')) {
        return {
          ok: true,
          json: async () => ({
            user: { user_id: 8, handle: 'bea', display_name: 'Bea' },
            stats: [],
            relation: { status: 'none' },
          }),
        };
      }
      if (String(url).includes('/api/profile')) {
        return { ok: true, json: async () => ({ user: signedInState.auth.user, stats: [] }) };
      }
      return { ok: true, json: async () => ({ posts: [], rows: [], groups: [], games: [] }) };
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: signedInState,
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/profile/bea']}>
          <Routes>
            <Route path="/profile/:handle" element={<Profile />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    await user.click(await screen.findByRole('button', { name: 'Add Friend' }));
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
    release();
    expect(await screen.findByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
  });

  test('restores Add Friend when the request fails', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url) === '/api/friends' && options.method === 'POST') {
        return { ok: false, status: 500, json: async () => ({ error: 'Could not add friend.' }) };
      }
      if (String(url).includes('/api/friends')) {
        return { ok: true, json: async () => ({ friends: [], incoming: [], outgoing: [] }) };
      }
      if (String(url).includes('/api/profile/player/')) {
        return {
          ok: true,
          json: async () => ({
            user: { user_id: 8, handle: 'bea', display_name: 'Bea' },
            stats: [],
            relation: { status: 'none' },
          }),
        };
      }
      if (String(url).includes('/api/profile')) {
        return { ok: true, json: async () => ({ user: signedInState.auth.user, stats: [] }) };
      }
      return { ok: true, json: async () => ({ posts: [], rows: [], groups: [], games: [] }) };
    });
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: signedInState,
    });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/profile/bea']}>
          <Routes>
            <Route path="/profile/:handle" element={<Profile />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    await user.click(await screen.findByRole('button', { name: 'Add Friend' }));
    expect(await screen.findByRole('button', { name: 'Add Friend' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not add friend.');
  });
});
