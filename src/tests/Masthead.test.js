import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import Masthead from '../components/Layout/Masthead';
import { MastheadSlot, MastheadSlotProvider } from '../components/Layout/MastheadSlot';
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

  test('keeps the gear on the header and opens support from settings', async () => {
    const user = userEvent.setup();
    window.matchMedia = media(false);
    renderMasthead({ user_id: 4, handle: 'ada', notifications: true, night_mode: false });
    const header = screen.getByTestId('masthead-actions');
    expect(screen.queryByText(/edition/i)).not.toBeInTheDocument();
    expect(screen.queryByText('YOUR DAILY GAMES. ONE SCORE.')).not.toBeInTheDocument();
    expect(within(header).queryByRole('link', { name: 'TikTok' })).not.toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: 'Support' })).not.toBeInTheDocument();
    expect(within(screen.getByTestId('desk-nav-row')).queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
    await user.click(within(header).getByRole('button', { name: 'Settings' }));
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    const tiktok = within(dialog).getByRole('link', { name: 'TikTok' });
    expect(tiktok).toHaveAttribute('href', 'https://www.tiktok.com/@thedailyscore.site');
    expect(tiktok.querySelector('svg')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms');
    expect(within(dialog).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(within(dialog).getByRole('button', { name: 'For Developers' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'How to Play' }));
    expect(screen.getByRole('heading', { name: 'How to Play' })).toBeInTheDocument();
  });

  test('moves the gear to the desk nav on a wide screen', () => {
    window.matchMedia = media(true);
    renderMasthead({ user_id: 4, handle: 'ada' });
    const row = screen.getByTestId('desk-nav-row');
    expect(screen.queryByTestId('masthead-actions')).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(within(row).queryByRole('link', { name: 'TikTok' })).not.toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Feed' })).toHaveAttribute('href', '/feed');
  });

  test('sits the gear on the page line on a phone', () => {
    window.matchMedia = media(false);
    render(
      <Provider store={configureStore({
        reducer: rootReducer,
        preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
      })}
      >
        <MemoryRouter>
          <MastheadSlotProvider>
            <Masthead />
            <div data-testid="title-row">
              <MastheadSlot />
            </div>
          </MastheadSlotProvider>
        </MemoryRouter>
      </Provider>
    );
    const row = screen.getByTestId('title-row');
    expect(screen.queryByTestId('masthead-actions')).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Log In' })).toBeInTheDocument();
  });

  test('puts the gear left of Log In on the post back row', () => {
    window.matchMedia = media(false);
    render(
      <Provider store={configureStore({
        reducer: rootReducer,
        preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
      })}
      >
        <MemoryRouter initialEntries={['/post/9']}>
          <MastheadSlotProvider>
            <Masthead />
            <div data-testid="back-row">
              <MastheadSlot />
            </div>
          </MastheadSlotProvider>
        </MemoryRouter>
      </Provider>
    );
    const row = screen.getByTestId('back-row');
    const gear = within(row).getByRole('button', { name: 'Settings' });
    const login = within(row).getByRole('link', { name: 'Log In' });
    expect(screen.queryByTestId('masthead-actions')).not.toBeInTheDocument();
    expect(gear.compareDocumentPosition(login) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('puts Log In beside the gear for a guest', async () => {
    const user = userEvent.setup();
    window.matchMedia = media(false);
    renderMasthead(null);
    const header = screen.getByTestId('masthead-actions');
    expect(within(header).getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'Log In' })).toHaveAttribute('href', '/login');
    expect(within(header).queryByRole('link', { name: 'TikTok' })).not.toBeInTheDocument();
    await user.click(within(header).getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('link', { name: 'TikTok' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'For Developers' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument();
  });
});
