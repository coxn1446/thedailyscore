import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import toast from 'react-hot-toast';
import { DeskNav, MobileTabBar } from '../components/Nav/DeskNav';
import rootReducer from '../store/rootReducer';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const Where = () => {
  const location = useLocation();
  return <div data-testid="where">{`${location.pathname}${location.search}`}</div>;
};

const renderNav = (user = null, path = '/board') => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user, isAuthenticated: Boolean(user?.user_id), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <DeskNav className="!flex" />
        <MobileTabBar />
      </MemoryRouter>
    </Provider>
  );
};

describe('DeskNav', () => {
  beforeEach(() => {
    toast.error.mockClear();
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ count: 0 }) }));
  });

  test('toasts a guest who opens Notifications and stays put', async () => {
    const user = userEvent.setup();
    renderNav(null);
    const links = screen.getAllByRole('link', { name: 'Notifications' });
    await user.click(links[0]);
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.getByTestId('where')).toHaveTextContent('/board');
  });

  test('opens Notifications when signed in', async () => {
    const user = userEvent.setup();
    renderNav({ user_id: 4, handle: 'ada' });
    await user.click(screen.getAllByRole('link', { name: 'Notifications' })[0]);
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications');
  });

  test('opens Feed from the desktop nav for a guest', async () => {
    const user = userEvent.setup();
    renderNav(null);
    const desktop = screen.getAllByRole('navigation', { name: 'Desks' })[0];
    expect(desktop).toHaveTextContent('Home');
    expect(desktop).toHaveTextContent('Board');
    expect(desktop).toHaveTextContent('Feed');
    expect(desktop).toHaveTextContent('Notifications');
    expect(desktop).toHaveTextContent('Profile');
    await user.click(screen.getByRole('link', { name: 'Feed' }));
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.getByTestId('where')).toHaveTextContent('/feed');
  });

  test('keeps Feed off the phone tab bar', () => {
    renderNav(null);
    const tabs = screen.getByTestId('mobile-tab-bar');
    expect(tabs).toHaveTextContent('Home');
    expect(tabs).toHaveTextContent('Board');
    expect(tabs).toHaveTextContent('Notifications');
    expect(tabs).toHaveTextContent('Profile');
    expect(tabs).not.toHaveTextContent('Feed');
  });

  test('marks the active desktop Feed link with the carmine underline', () => {
    renderNav(null, '/feed');
    const feed = screen.getByRole('link', { name: 'Feed' });
    expect(feed).toHaveClass('border-secondary');
    expect(feed).toHaveAttribute('aria-current', 'page');
  });
});
