import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import Admin from '../routes/Admin';
import rootReducer from '../store/rootReducer';

const renderAdmin = (user) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user, isAuthenticated: Boolean(user?.user_id), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <Admin />
      </MemoryRouter>
    </Provider>
  );
};

describe('Admin desk', () => {
  test('hides the desk from a reader', () => {
    renderAdmin({ user_id: 4, handle: 'ada', is_admin: false });
    expect(screen.queryByTestId('desk-admin')).not.toBeInTheDocument();
  });

  test('lists feature requests and marks them seen', async () => {
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/admin/features')) {
        return {
          ok: true,
          json: async () => ({
            features: [{
              feature_request_id: 8,
              body: 'Night charts',
              seen: false,
              created_at: '2026-12-05T15:00:00.000Z',
              handle: 'ada',
              display_name: 'Ada',
            }],
          }),
        };
      }
      if (String(url).includes('/api/admin/requests/seen') && options.method === 'POST') {
        return { ok: true, json: async () => ({ count: 0 }) };
      }
      if (String(url).includes('/api/admin/requests')) {
        return { ok: true, json: async () => ({ requests: [] }) };
      }
      if (String(url).includes('/api/admin/bugs')) {
        return { ok: true, json: async () => ({ reports: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderAdmin({ user_id: 1, handle: 'will', is_admin: true });
    expect(await screen.findByText('Night charts')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Feature requests' })).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/requests/seen',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  test('hides a feature request from the desk', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/admin/features/8/hidden') && options.method === 'POST') {
        return { ok: true, json: async () => ({ hidden: true }) };
      }
      if (String(url).includes('/api/admin/features')) {
        return {
          ok: true,
          json: async () => ({
            features: [{
              feature_request_id: 8,
              body: 'Night charts',
              seen: true,
              created_at: '2026-12-05T15:00:00.000Z',
              handle: 'ada',
              display_name: 'Ada',
            }],
          }),
        };
      }
      if (String(url).includes('/api/admin/requests')) {
        return { ok: true, json: async () => ({ requests: [] }) };
      }
      if (String(url).includes('/api/admin/bugs')) {
        return { ok: true, json: async () => ({ reports: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderAdmin({ user_id: 1, handle: 'will', is_admin: true });
    expect(await screen.findByText('Night charts')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/features/8/hidden',
        expect.objectContaining({ method: 'POST' })
      );
    });
    expect(screen.queryByText('Night charts')).not.toBeInTheDocument();
  });

  test('approves a pending partner app', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/admin/oauth-clients/ds_abc/approve') && options.method === 'POST') {
        return { ok: true, json: async () => ({ app: { client_id: 'ds_abc', review_status: 'approved', game_slug: 'wordle' } }) };
      }
      if (String(url).includes('/api/admin/oauth-clients')) {
        return {
          ok: true,
          json: async () => ({
            clients: [{
              client_id: 'ds_abc',
              name: 'Daily Puzzle',
              requested_game_name: 'Daily Puzzle',
              review_status: 'pending',
              handle: 'ada',
              display_name: 'Ada',
            }],
            games: [{ slug: 'wordle', name: 'Wordle' }],
          }),
        };
      }
      if (String(url).includes('/api/admin/features')) {
        return { ok: true, json: async () => ({ features: [] }) };
      }
      if (String(url).includes('/api/admin/requests')) {
        return { ok: true, json: async () => ({ requests: [] }) };
      }
      if (String(url).includes('/api/admin/bugs')) {
        return { ok: true, json: async () => ({ reports: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderAdmin({ user_id: 1, handle: 'will', is_admin: true });
    expect(await screen.findByText('ds_abc')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Game slug'), 'wordle');
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/oauth-clients/ds_abc/approve',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  test('marks a pending partner app not approved', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/admin/oauth-clients/ds_abc/reject') && options.method === 'POST') {
        return { ok: true, json: async () => ({ app: { client_id: 'ds_abc', review_status: 'rejected' } }) };
      }
      if (String(url).includes('/api/admin/oauth-clients')) {
        return {
          ok: true,
          json: async () => ({
            clients: [{
              client_id: 'ds_abc',
              name: 'Daily Puzzle',
              requested_game_name: 'Daily Puzzle',
              review_status: 'pending',
              handle: 'ada',
              display_name: 'Ada',
            }],
            games: [{ slug: 'wordle', name: 'Wordle' }],
          }),
        };
      }
      if (String(url).includes('/api/admin/features')) {
        return { ok: true, json: async () => ({ features: [] }) };
      }
      if (String(url).includes('/api/admin/requests')) {
        return { ok: true, json: async () => ({ requests: [] }) };
      }
      if (String(url).includes('/api/admin/bugs')) {
        return { ok: true, json: async () => ({ reports: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderAdmin({ user_id: 1, handle: 'will', is_admin: true });
    expect(await screen.findByText('ds_abc')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Message'), 'Not a fit.');
    await user.click(screen.getByRole('button', { name: 'Not Approved' }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/oauth-clients/ds_abc/reject',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  test('sends a reply on a developer support request', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/admin/support/3/messages') && options.method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            message: {
              message_id: 2,
              body: 'Use the full callback URL.',
              from_admin: true,
            },
          }),
        };
      }
      if (String(url).includes('/api/admin/support')) {
        return {
          ok: true,
          json: async () => ({
            requests: [{
              support_request_id: 3,
              subject: 'Redirect URI',
              body: 'Need a redirect example.',
              seen: true,
              created_at: '2026-12-27T18:00:00.000Z',
              handle: 'ada',
              display_name: 'Ada',
              messages: [{
                message_id: 1,
                body: 'Need a redirect example.',
                from_admin: false,
                author: { display_name: 'Ada', handle: 'ada' },
              }],
            }],
          }),
        };
      }
      if (String(url).includes('/api/admin/features')) {
        return { ok: true, json: async () => ({ features: [] }) };
      }
      if (String(url).includes('/api/admin/requests')) {
        return { ok: true, json: async () => ({ requests: [] }) };
      }
      if (String(url).includes('/api/admin/bugs')) {
        return { ok: true, json: async () => ({ reports: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderAdmin({ user_id: 1, handle: 'will', is_admin: true });
    expect(await screen.findByRole('heading', { name: 'Redirect URI' })).toBeInTheDocument();
    expect(screen.getByText('Need a redirect example.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Developer support' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Reply'), 'Use the full callback URL.');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/support/3/messages',
        expect.objectContaining({ method: 'POST' })
      );
    });
    expect(await screen.findByText('Use the full callback URL.', { selector: 'p' })).toBeInTheDocument();
  });

  test('sends a reply on a feature request', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (url, options = {}) => {
      if (String(url).includes('/api/admin/features/8/reply') && options.method === 'POST') {
        return { ok: true, json: async () => ({ reply: 'Night charts are next.', replied_at: '2026-12-24T18:00:00.000Z' }) };
      }
      if (String(url).includes('/api/admin/features')) {
        return {
          ok: true,
          json: async () => ({
            features: [{
              feature_request_id: 8,
              body: 'Night charts',
              seen: true,
              created_at: '2026-12-05T15:00:00.000Z',
              handle: 'ada',
              display_name: 'Ada',
            }],
          }),
        };
      }
      if (String(url).includes('/api/admin/requests')) {
        return { ok: true, json: async () => ({ requests: [] }) };
      }
      if (String(url).includes('/api/admin/bugs')) {
        return { ok: true, json: async () => ({ reports: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    renderAdmin({ user_id: 1, handle: 'will', is_admin: true });
    expect(await screen.findByText('Night charts')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Reply'), 'Night charts are next.');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/features/8/reply',
        expect.objectContaining({ method: 'POST' })
      );
    });
    expect(await screen.findByText('Night charts are next.', { selector: 'p' })).toBeInTheDocument();
  });
});
