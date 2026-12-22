import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import GameMenu from '../components/Home/GameMenu';
import rootReducer from '../store/rootReducer';

const renderMenu = () => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: { user: null, isAuthenticated: false, isLoading: false } },
  });
  return render(
    <Provider store={store}>
      <GameMenu games={games} onOpen={() => {}} buttonClassName="" />
    </Provider>
  );
};

const games = [
  { slug: 'map-tap', name: 'Map Tap', href: 'https://maptap.gg', genre: 'geography' },
  { slug: 'wordle', name: 'Wordle', href: 'https://www.nytimes.com/games/wordle/index.html', genre: 'words' },
];

describe('GameMenu', () => {
  const previousHeight = window.innerHeight;

  beforeEach(() => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ games: [], rows: [] }),
    }));
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: previousHeight });
    document.querySelector('[data-testid="mobile-tab-bar"]')?.remove();
  });

  test('keeps the games menu above the phone tab bar', async () => {
    const tab = document.createElement('nav');
    tab.setAttribute('data-testid', 'mobile-tab-bar');
    tab.getBoundingClientRect = () => ({
      top: 785,
      bottom: 844,
      height: 59,
      left: 0,
      right: 390,
      width: 390,
      x: 0,
      y: 785,
      toJSON: () => {},
    });
    document.body.appendChild(tab);

    const user = userEvent.setup();
    renderMenu();
    const button = screen.getByRole('button', { name: 'Play' });
    button.getBoundingClientRect = () => ({
      top: 205,
      bottom: 237,
      height: 32,
      left: 16,
      right: 100,
      width: 84,
      x: 16,
      y: 205,
      toJSON: () => {},
    });

    await user.click(button);
    const menu = await screen.findByRole('navigation', { name: 'Games' });
    expect(parseFloat(menu.style.maxHeight)).toBe(785 - 237 - 16);
    expect(menu.style.top).toBe('245px');
  });
});
