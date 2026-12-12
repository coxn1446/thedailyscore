import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import Masthead from '../components/Layout/Masthead';
import rootReducer from '../store/rootReducer';

const media = (matches) => jest.fn().mockImplementation(() => ({
  matches,
  media: '(min-width: 64rem)',
  onchange: null,
  addListener: jest.fn(),
  removeListener: jest.fn(),
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  dispatchEvent: jest.fn(),
}));

const renderMasthead = (user = null) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user, isAuthenticated: Boolean(user?.user_id), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <Masthead />
      </MemoryRouter>
    </Provider>
  );
};

describe('Masthead support and settings', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  test('keeps the support mark and gear on the edition line', async () => {
    const user = userEvent.setup();
    window.matchMedia = media(false);
    renderMasthead({ user_id: 4, handle: 'ada', notifications: true, night_mode: false });
    const edition = screen.getByTestId('edition-actions');
    expect(within(edition).getByRole('link', { name: 'TikTok' })).toHaveAttribute(
      'href',
      'https://www.tiktok.com/@thedailyscore.site'
    );
    expect(within(edition).getByRole('button', { name: 'Support' })).toBeInTheDocument();
    expect(within(screen.getByTestId('desk-nav-row')).queryByRole('button', { name: 'Support' })).not.toBeInTheDocument();
    await user.click(within(edition).getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
  });

  test('moves the support mark and gear to the desk nav on a wide screen', () => {
    window.matchMedia = media(true);
    renderMasthead({ user_id: 4, handle: 'ada' });
    const row = screen.getByTestId('desk-nav-row');
    expect(within(row).getByRole('link', { name: 'TikTok' })).toHaveAttribute(
      'href',
      'https://www.tiktok.com/@thedailyscore.site'
    );
    expect(within(row).getByRole('button', { name: 'Support' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(within(screen.getByTestId('edition-actions')).queryByRole('button', { name: 'Support' })).not.toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Home' })).toBeInTheDocument();
  });

  test('puts Log In beside support for a guest', () => {
    window.matchMedia = media(false);
    renderMasthead(null);
    const edition = screen.getByTestId('edition-actions');
    expect(within(edition).getByRole('link', { name: 'TikTok' })).toHaveAttribute(
      'href',
      'https://www.tiktok.com/@thedailyscore.site'
    );
    expect(within(edition).getByRole('button', { name: 'Support' })).toBeInTheDocument();
    expect(within(edition).getByRole('link', { name: 'Log In' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
  });
});
