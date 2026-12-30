import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import authReducer from '../store/auth.reducer';
import OAuthAuthorize from '../routes/OAuthAuthorize';

jest.mock('../helpers/oauthHelpers', () => ({
  fetchAuthorize: jest.fn(),
  postConsent: jest.fn(),
}));

jest.mock('../helpers/authHelpers', () => ({
  loginWithPassword: jest.fn(),
  googleLoginUrl: () => '/api/auth/google',
  appleLoginUrl: () => '/api/auth/apple',
  openSystemBrowserForOAuthStart: jest.fn(),
}));

jest.mock('../helpers/oauthConfig', () => ({
  fetchAuthConfig: jest.fn(async () => ({})),
}));

const { fetchAuthorize } = require('../helpers/oauthHelpers');

const renderAuthorize = (auth) => {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: { auth },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/oauth/authorize?client_id=factoroid&state=state-123']}>
        <OAuthAuthorize />
      </MemoryRouter>
    </Provider>
  );
};

describe('OAuthAuthorize', () => {
  test('shows consent facts for a signed-in reader', async () => {
    fetchAuthorize.mockResolvedValue({
      ok: true,
      status: 'consent',
      client: { name: 'Factoroid' },
      user: { handle: 'ada', display_name: 'Ada', portrait_url: null },
      csrf: 'csrf',
      facts: [
        'Factoroid wants to see your Daily Score handle, display name, and portrait',
        'Factoroid wants to post your Factoroid result to The Daily Score',
        'Factoroid will not receive your email, friends, or other games',
        'You can disconnect in Settings',
      ],
    });
    renderAuthorize({
      user: { user_id: 4, handle: 'ada', display_name: 'Ada' },
      isAuthenticated: true,
      isLoading: false,
    });
    expect(await screen.findByRole('heading', { name: 'Connect Factoroid' })).toBeInTheDocument();
    expect(screen.getByText(/will not receive your email, friends, or other games/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deny' })).toBeInTheDocument();
  });

  test('shows the unregistered-game error', async () => {
    const err = new Error('This game is not set up with The Daily Score.');
    err.payload = { stay: true };
    fetchAuthorize.mockRejectedValue(err);
    renderAuthorize({ user: null, isAuthenticated: false, isLoading: false });
    expect(await screen.findByRole('heading', { name: 'Sign in with The Daily Score' })).toBeInTheDocument();
    expect(screen.getByText('This game is not set up with The Daily Score.')).toBeInTheDocument();
  });

  test('asks a signed-out reader to sign in', async () => {
    fetchAuthorize.mockResolvedValue({
      ok: true,
      status: 'signed_out',
      client: { name: 'Factoroid' },
    });
    renderAuthorize({ user: null, isAuthenticated: false, isLoading: false });
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
