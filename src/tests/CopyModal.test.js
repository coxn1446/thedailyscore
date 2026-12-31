import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CopyModal from '../components/Home/CopyModal';

const scores = [
  { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guesses: 3, solved: true },
  { slug: 'krillion', name: 'Krillion', rank_basis: 'score', score: 355, solved: true },
];

describe('CopyModal', () => {
  test('caps the dialog at the friends list height', () => {
    const many = Array.from({ length: 16 }, (_, index) => ({
      slug: 'wordle',
      name: `Wordle ${index + 1}`,
      rank_basis: 'guesses',
      guesses: 3,
      solved: true,
    }));
    render(<CopyModal on="2026-12-08" scores={many} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Copy Today’s Scores' });
    expect(dialog).toHaveClass('overflow-hidden');
    expect(dialog.querySelector('.overflow-y-auto')).toHaveClass('overflow-y-auto');
    expect(screen.getAllByRole('checkbox')).toHaveLength(16);
  });

  test('previews the live copy text and hides Instagram on the web', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    render(<CopyModal on="2026-09-30" scores={scores} onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'Copy Today’s Scores' });
    expect(dialog).toHaveTextContent('The Daily Score | Sep 30, 2026');
    expect(dialog).toHaveTextContent('Wordle');
    expect(dialog).toHaveTextContent('3/6');
    expect(screen.queryByRole('button', { name: 'Share to Instagram' })).not.toBeInTheDocument();
    expect(screen.getByText(/Instagram Story cards are available on the iOS app/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Select all' }));
    expect(screen.getByRole('checkbox', { name: /Wordle/ })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});
