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

const renderNav = (user = null) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user, isAuthenticated: Boolean(user?.user_id), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/board']}>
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
});
