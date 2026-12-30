import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import App from '../components/App';
import rootReducer from '../store/rootReducer';
import { developersLocation } from '../helpers/developersHost';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
  Toaster: () => null,
}));

describe('developers redirect', () => {
  test('sends /developers to the developers site', async () => {
    const replace = jest.spyOn(developersLocation, 'replace').mockImplementation(() => {});
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/auth/config')) {
        return { ok: true, json: async () => ({ googleClientId: null, appleClientId: null }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) };
    });
    const store = configureStore({ reducer: rootReducer });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/developers']}>
          <App />
        </MemoryRouter>
      </Provider>
    );
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('http://developers.localhost:3001');
    });
    replace.mockRestore();
  });
});
