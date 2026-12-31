import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VerifyEmail from '../routes/VerifyEmail';

jest.mock('../helpers/authHelpers', () => ({
  verifyEmail: jest.fn(),
}));

const { verifyEmail } = require('../helpers/authHelpers');

describe('Verify email', () => {
  test('sets type while the token is checked', () => {
    verifyEmail.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter initialEntries={['/verify-email?token=abc']}>
        <VerifyEmail />
      </MemoryRouter>
    );
    expect(screen.getByText('Setting type…')).toBeInTheDocument();
  });

  test('confirms a live token', async () => {
    verifyEmail.mockResolvedValue({});
    render(
      <MemoryRouter initialEntries={['/verify-email?token=abc']}>
        <VerifyEmail />
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Email confirmed' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/');
  });

  test('sends an expired token back to sign in', async () => {
    verifyEmail.mockRejectedValue(new Error('expired'));
    render(
      <MemoryRouter initialEntries={['/verify-email?token=bad']}>
        <VerifyEmail />
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Link expired' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });
});
