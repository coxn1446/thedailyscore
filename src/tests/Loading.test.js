import React from 'react';
import { render, screen } from '@testing-library/react';
import Loading from '../components/Loading/Loading';

describe('Loading', () => {
  test('sets type while a desk loads', () => {
    render(<Loading />);
    expect(screen.getByText('Setting type…')).toBeInTheDocument();
  });
});
