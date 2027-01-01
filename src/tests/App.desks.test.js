import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import toast from 'react-hot-toast';
import App from '../components/App';
import { resetSessionClientForTests, sessionDocument } from '../helpers/sessionClient';
import rootReducer from '../store/rootReducer';
import { AUTH_USER_KEY, cacheGet, cacheSet } from '../utils/sessionCache';
import { developersLocation } from '../helpers/developersHost';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
  Toaster: () => null,
}));

const signedInUser = {
  user_id: 7,
  display_name: 'Ada Lovelace',
  handle: 'ada_l',
  email: 'ada@example.com',
  timezone: 'America/New_York',
  needs_handle: false,
};

function renderApp(path = '/') {
  const store = configureStore({ reducer: rootReducer });
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>
  );
  return { store, ...view };
}

describe('App desks and sign-in', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
  });

  test('opens the desk for a guest', async () => {
    global.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      if (path.includes('/api/board/glance') || path.includes('/api/news') || path.includes('/api/hill') || path.includes('/api/streaks') || path.includes('/api/feed') || path.includes('/api/scores/today')) {
        return { ok: true, status: 200, json: async () => ({ posts: [], scores: [], games: [], rows: [] }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
    renderApp('/');
    expect(await screen.findByTestId('desk-home')).toBeInTheDocument();
    expect(screen.getByTestId('masthead')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Log In' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Support' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  test('opens the feed for a guest', async () => {
    global.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      if (path.includes('/api/feed')) {
        return { ok: true, status: 200, json: async () => ({ posts: [], scope: 'everyone' }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
    renderApp('/feed');
    expect(await screen.findByTestId('desk-feed')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Feed' })).toBeInTheDocument();
    expect(screen.getByTestId('masthead')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  test('opens Support and keeps a feature request behind sign-in', async () => {
    toast.error.mockClear();
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      if (path.includes('/api/board/glance') || path.includes('/api/news') || path.includes('/api/hill') || path.includes('/api/streaks') || path.includes('/api/feed') || path.includes('/api/scores/today')) {
        return { ok: true, status: 200, json: async () => ({ posts: [], scores: [], games: [], rows: [] }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
    renderApp('/');
    expect(await screen.findByTestId('desk-home')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'How to Play' }));
    expect(screen.getByRole('heading', { name: 'How to Play' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Request A Feature' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.queryByLabelText('Feature')).not.toBeInTheDocument();
  });

  test('toasts a guest who opens Notifications and returns home', async () => {
    toast.error.mockClear();
    global.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      if (path.includes('/api/board/glance') || path.includes('/api/news') || path.includes('/api/hill') || path.includes('/api/streaks') || path.includes('/api/feed') || path.includes('/api/scores/today')) {
        return { ok: true, status: 200, json: async () => ({ posts: [], scores: [], games: [], rows: [] }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
    renderApp('/notifications');
    expect(await screen.findByTestId('desk-home')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  test('asks the server before opening the desk for a saved reader', async () => {
    cacheSet(AUTH_USER_KEY, signedInUser);
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, status: 200, json: async () => ({ user: signedInUser }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    renderApp('/');
    expect(await screen.findByTestId('desk-home')).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ credentials: 'include', cache: 'no-store' })
    );
  });

  test('reloads once for a saved reader with no session, then sends them to sign-in', async () => {
    cacheSet(AUTH_USER_KEY, signedInUser);
    const reload = jest.spyOn(sessionDocument, 'reload').mockImplementation(() => {});

    const first = renderApp('/');
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('desk-home')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(cacheGet(AUTH_USER_KEY)).toEqual(signedInUser);

    first.unmount();
    resetSessionClientForTests();
    reload.mockClear();
    renderApp('/');

    expect(await screen.findByTestId('desk-home')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Log In' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    expect(cacheGet(AUTH_USER_KEY)).toBeUndefined();
    reload.mockRestore();
  });

  test('shows the masthead and three desks for a signed-in reader', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, json: async () => ({ user: signedInUser }) };
      }
      if (String(url).includes('/api/scores/logged-today')) {
        return { ok: true, json: async () => ({ count: 2 }) };
      }
      if (String(url).includes('/api/scores/gazette')) {
        return { ok: true, json: async () => ({ cards: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderApp('/');
    expect(await screen.findByTestId('masthead')).toBeInTheDocument();
    expect(screen.queryByText('The Social Broadsheet of Daily Games')).not.toBeInTheDocument();
    expect(screen.queryByText('YOUR DAILY GAMES. ONE SCORE.')).not.toBeInTheDocument();
    expect(screen.queryByText(/Latest sync/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('colophon')).not.toBeInTheDocument();
    const tabs = screen.getByTestId('mobile-tab-bar');
    expect(within(tabs).getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(within(tabs).getByRole('link', { name: 'Board' })).toBeInTheDocument();
    expect(within(tabs).queryByRole('link', { name: 'Feed' })).not.toBeInTheDocument();
    expect(within(tabs).queryByRole('link', { name: 'Groups' })).not.toBeInTheDocument();
    expect(within(tabs).queryByRole('link', { name: 'Messages' })).not.toBeInTheDocument();
    expect(within(tabs).getByRole('link', { name: 'Profile' })).toBeInTheDocument();
    expect(within(tabs).queryByRole('link', { name: /Admin/ })).not.toBeInTheDocument();
    expect(within(tabs).getByText('A')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Home' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Board' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Profile' }).length).toBeGreaterThan(0);
    expect(await screen.findByTestId('desk-home')).toBeInTheDocument();
    expect(screen.queryByTestId('gazette')).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toMatch(/material-symbols|Material Symbols/i);
  });

  test('asks a signed-in reader to accept the current policies before chrome', async () => {
    const user = userEvent.setup();
    const agreed = { ...signedInUser, needs_tos_acceptance: false, needs_privacy_acceptance: false };
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/auth/me')) {
        return {
          ok: true,
          json: async () => ({
            user: { ...signedInUser, needs_tos_acceptance: true, needs_privacy_acceptance: true },
          }),
        };
      }
      if (String(url).includes('/api/auth/policies') && options.method === 'POST') {
        return { ok: true, json: async () => ({ user: agreed }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderApp('/');
    const dialog = await screen.findByRole('dialog', { name: 'Terms and Privacy' });
    expect(dialog).toHaveClass('max-w-sm');
    expect(dialog.parentElement).toHaveClass('items-center', 'justify-center');
    expect(screen.getByText(/changed on December 31, 2026/)).toBeInTheDocument();
    expect(screen.getByTestId('masthead')).toBeInTheDocument();
    expect(screen.getByTestId('desk-home')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Terms and Privacy' })).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('desk-home')).toBeInTheDocument();
  });

  test('keeps a Google account on the handle desk before chrome', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/me')) {
        return {
          ok: true,
          json: async () => ({
            user: { ...signedInUser, handle: null, needs_handle: true },
          }),
        };
      }
      if (String(url).includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Choose a handle' })).toBeInTheDocument();
    expect(screen.getByLabelText('Handle')).toBeInTheDocument();
    expect(screen.queryByTestId('masthead')).not.toBeInTheDocument();
  });

  test('keeps partner authorize bare for a signed-in reader', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, json: async () => ({ user: signedInUser }) };
      }
      if (String(url).includes('/api/oauth/authorize')) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            status: 'consent',
            client: { client_id: 'factoroid', name: 'Factoroid' },
            user: { handle: 'ada_l', display_name: 'Ada Lovelace', portrait_url: null },
            csrf: 'csrf',
            facts: [
              'Factoroid wants to see your Daily Score handle, display name, and portrait',
              'Factoroid wants to post your Factoroid result to The Daily Score',
              'Factoroid will not receive your email, friends, or other games',
              'You can disconnect in Settings',
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderApp('/oauth/authorize?response_type=code&client_id=factoroid&redirect_uri=https%3A%2F%2Ffactoroid.io%2Foauth%2Fcallback&scope=profile%3Aread%20scores%3Awrite&state=state-123&code_challenge=abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ&code_challenge_method=S256');
    expect(await screen.findByRole('heading', { name: 'Connect Factoroid' })).toBeInTheDocument();
    expect(screen.queryByTestId('masthead')).not.toBeInTheDocument();
    expect(screen.queryByTestId('mobile-tab-bar')).not.toBeInTheDocument();
  });

  test('opens For Developers from Settings and keeps the page bare', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      if (path.includes('/api/board/glance') || path.includes('/api/news') || path.includes('/api/hill') || path.includes('/api/streaks') || path.includes('/api/feed') || path.includes('/api/scores/today')) {
        return { ok: true, status: 200, json: async () => ({ posts: [], scores: [], games: [], rows: [] }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
    renderApp('/');
    expect(await screen.findByTestId('desk-home')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const assign = jest.spyOn(developersLocation, 'assign').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: 'For Developers' }));
    expect(assign).toHaveBeenCalledWith('http://developers.localhost:3001');
    assign.mockRestore();
  });

  test('redirects /developers to the developers site', async () => {
    const replace = jest.spyOn(developersLocation, 'replace').mockImplementation(() => {});
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, json: async () => ({ user: signedInUser }) };
      }
      return { ok: true, json: async () => ({}) };
    });
    renderApp('/developers');
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('http://developers.localhost:3001');
    });
    replace.mockRestore();
  });

  test('shows Admin and an unseen badge only for an admin', async () => {
    const admin = { ...signedInUser, is_admin: true };
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, json: async () => ({ user: admin }) };
      }
      if (String(url).includes('/api/admin/requests/unseen')) {
        return { ok: true, json: async () => ({ count: 2 }) };
      }
      if (String(url).includes('/api/friends')) {
        return { ok: true, json: async () => ({ incoming: [], outgoing: [], friends: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderApp('/');
    const tabs = await screen.findByTestId('mobile-tab-bar');
    expect(await within(tabs).findByRole('link', { name: /Admin/ })).toBeInTheDocument();
    expect(within(tabs).getByText('2')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Admin/ }).length).toBeGreaterThan(1);
  });

  test('restores night mode from the account and clears it on sign-out', async () => {
    const user = userEvent.setup();
    const nightUser = { ...signedInUser, night_mode: true };
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, json: async () => ({ user: nightUser }) };
      }
      if (String(url).includes('/api/profile')) {
        return { ok: true, json: async () => ({ user: nightUser, stats: [] }) };
      }
      if (String(url).includes('/api/auth/logout') && options.method === 'POST') {
        return { ok: true, json: async () => ({ success: true }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderApp('/profile');
    expect(await screen.findByTestId('desk-profile')).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement).toHaveClass('night'));
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Sign Out' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Guest' })).toBeInTheDocument();
      expect(document.documentElement).not.toHaveClass('night');
    });
  });

  test('signs out from Settings', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, json: async () => ({ user: signedInUser }) };
      }
      if (String(url).includes('/api/auth/logout') && options.method === 'POST') {
        return { ok: true, json: async () => ({ success: true }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderApp('/profile');
    expect(await screen.findByTestId('desk-profile')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Sign Out' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Guest' })).toBeInTheDocument();
    });
    expect(screen.getAllByRole('link', { name: 'Log In' }).length).toBeGreaterThan(0);
  });

  test('confirming delete profile opens sign-in with account deleted', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/auth/me')) {
        return { ok: true, status: 200, json: async () => ({ user: signedInUser }) };
      }
      if (options.method === 'DELETE') {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      if (String(url).includes('/api/profile')) {
        return { ok: true, status: 200, json: async () => ({ user: signedInUser, stats: [] }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    renderApp('/profile');
    await screen.findByTestId('desk-profile');
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Delete Profile' }));
    await user.click(screen.getByRole('button', { name: 'Delete account' }));

    expect(await screen.findByText('Account deleted.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Handle')).not.toBeInTheDocument();
  });

  test('opens a TikTok news story for a guest on the filled desk', async () => {
    global.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      if (path === '/api/news/tiktok%3A1' || path === '/api/news/tiktok:1') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            story: {
              id: 'tiktok:1',
              kind: 'tiktok',
              headline: 'Today on the desk',
              created_at: '2026-12-30T16:00:00.000Z',
              like_count: 0,
              liked: false,
              comment_count: 0,
              game: null,
            },
            comments: [],
          }),
        };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
    renderApp('/news/tiktok%3A1');
    expect(await screen.findByRole('heading', { name: 'Today on the desk' })).toBeInTheDocument();
    expect(screen.getByTestId('masthead')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Comments' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveClass('overflow-hidden');
    expect(screen.getByRole('main').firstElementChild).toHaveClass('h-full');
  });
});
