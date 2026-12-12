import React from 'react';
import { render, screen } from '@testing-library/react';
import CopyModal from '../components/Home/CopyModal';

describe('CopyModal', () => {
  test('caps the dialog at the friends list height', () => {
    const scores = Array.from({ length: 16 }, (_, index) => ({
      slug: 'wordle',
      name: `Wordle ${index + 1}`,
      rank_basis: 'guesses',
      guesses: 3,
      solved: true,
    }));
    render(<CopyModal on="2026-12-08" scores={scores} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Copy' });
    expect(dialog).toHaveClass('max-h-[70dvh]', 'overflow-hidden');
    expect(screen.getByRole('list')).toHaveClass('overflow-y-auto');
    expect(screen.getAllByRole('checkbox')).toHaveLength(16);
  });
});
