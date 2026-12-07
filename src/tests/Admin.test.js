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
});
