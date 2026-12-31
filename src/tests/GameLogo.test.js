import React from 'react';
import { render } from '@testing-library/react';
import GameLogo from '../components/Brand/GameLogo';

describe('GameLogo', () => {
  test('marks Songless, Glyph, and Semantle for night lift', () => {
    const { container: songless } = render(<GameLogo slug="songless" />);
    const { container: glyph } = render(<GameLogo slug="glyph" />);
    const { container: semantle } = render(<GameLogo slug="semantle" />);
    const { container: wordle } = render(<GameLogo slug="wordle" />);
    expect(songless.querySelector('img')).toHaveClass('songless-logo');
    expect(glyph.querySelector('img')).toHaveClass('glyph-logo');
    expect(semantle.querySelector('img')).toHaveClass('semantle-logo');
    expect(wordle.querySelector('img')).not.toHaveClass('songless-logo');
  });
});
