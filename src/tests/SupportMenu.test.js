import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';
import SupportMenu from '../components/Support/SupportMenu';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const renderSupport = (signedIn = false) => render(
  <SupportMenu open signedIn={signedIn} onClose={() => {}} />
);

describe('Support', () => {
  beforeEach(() => {
    toast.error.mockClear();
    toast.success.mockClear();
    global.fetch = jest.fn();
  });

  test('shows how to play and keeps a feature request behind sign-in', async () => {
    const user = userEvent.setup();
    renderSupport(false);
    expect(screen.getByRole('dialog', { name: 'Support' })).toBeInTheDocument();
    expect(screen.queryByText('Paste your daily game score here')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'How to Play' }));
    expect(screen.getByRole('dialog', { name: 'How to Play' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How to Play' })).toBeInTheDocument();
    expect(screen.getByText('Paste your daily game score here')).toBeInTheDocument();
    expect(screen.getByText('What did you play today?')).toBeInTheDocument();
    expect(screen.getByText('Opens a modal with links to games')).toBeInTheDocument();
    expect(screen.getByText('Copies the scores you select')).toBeInTheDocument();
    expect(screen.getByText('Shares your Daily Score to Instagram')).toBeInTheDocument();
    expect(screen.getByText('Replaces Copy once a score is pasted')).toBeInTheDocument();
    expect(screen.getByText('Posts your score')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Request A Feature' }));
    expect(toast.error).toHaveBeenCalledWith('You must log in to do that');
    expect(screen.queryByLabelText('Feature')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Request A Game' }));
    expect(screen.queryByLabelText('Game')).not.toBeInTheDocument();
  });

  test('files a feature for a signed-in reader', async () => {
    const user = userEvent.setup();
    global.fetch.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ request: { feature_request_id: 8 } }),
    });
    renderSupport(true);
    await user.click(screen.getByRole('button', { name: 'Request A Feature' }));
    await user.type(screen.getByLabelText('Feature'), 'Night charts');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Request filed');
    });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/feature-requests',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ feature: 'Night charts' }),
      })
    );
    expect(screen.getByText('Request filed.')).toBeInTheDocument();
  });

  test('files a game for a signed-in reader', async () => {
    const user = userEvent.setup();
    global.fetch.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ request: { request_id: 1 } }),
    });
    renderSupport(true);
    await user.click(screen.getByRole('button', { name: 'Request A Game' }));
    await user.type(screen.getByLabelText('Game'), 'Quordle');
    await user.type(screen.getByLabelText('Note'), 'Daily');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Request filed');
    });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/game-requests',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ game_name: 'Quordle', note: 'Daily' }),
      })
    );
  });
});
