import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import PasteModal from '../components/Home/PasteModal';
import rootReducer from '../store/rootReducer';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const renderModal = (user = { user_id: 4, handle: 'ada' }) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user, isAuthenticated: Boolean(user), isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <PasteModal onClose={() => {}} />
      </MemoryRouter>
    </Provider>
  );
};

describe('PasteModal', () => {
  test('posts a paste the same way as the home desk', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/api/scores/preview')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score' },
            puzzle_number: 74,
            score: 355,
          }),
        };
      }
      if (String(url).includes('/api/scores')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ score_id: 9, global_rank: 2, game: { slug: 'krillion' } }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    const user = userEvent.setup();
    const onClose = jest.fn();
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: {
        auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
      },
    });
    render(
      <Provider store={store}>
        <MemoryRouter>
          <PasteModal onClose={onClose} />
        </MemoryRouter>
      </Provider>
    );
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(toast.error).toHaveBeenCalledWith('Paste a result.');
    await user.type(screen.getByLabelText('Result'), 'Krillion #74\n355');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/scores/preview'))).toBe(true);
    expect(onClose).toHaveBeenCalled();
  });

  test('opens the paste dialog', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: 'Paste Score' })).toBeInTheDocument();
  });
});
