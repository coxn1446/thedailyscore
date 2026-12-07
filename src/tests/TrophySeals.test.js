import React from 'react';
import { render } from '@testing-library/react';
import {
  TROPHY_SEAL_IDS,
  TROPHY_SEAL_TITLES,
  TrophySeal,
} from '../components/Brand/TrophySeals';

describe('TrophySeals', () => {
  test('registers global and metal seals', () => {
    expect(TROPHY_SEAL_IDS).toEqual(expect.arrayContaining([
      'first_filing',
      'daily_sweep',
      'week_streak_7',
      'day_games_silver',
      'filed_10',
      'game_filed_100',
      'new_high_gold',
      'new_high_silver',
      'new_high_bronze',
      'podium_gold',
      'podium_silver',
      'podium_bronze',
    ]));
    for (const id of TROPHY_SEAL_IDS) {
      expect(TROPHY_SEAL_TITLES[id]).toBeTruthy();
    }
  });

  test('renders metal seals with a game logo slot', () => {
    const { container } = render(
      <TrophySeal trophyId="podium_gold" gameSlug="wordle" className="h-8 w-8" />
    );
    expect(container.querySelector('svg')).toBeTruthy();
  });

  test('separates new high peak from podium steps in the kind band', () => {
    const peak = render(
      <TrophySeal trophyId="new_high_gold" gameSlug="wordle" className="h-8 w-8" />
    );
    const steps = render(
      <TrophySeal trophyId="podium_gold" gameSlug="wordle" className="h-8 w-8" />
    );
    const peakPath = peak.container.querySelector('path');
    expect(peakPath).toBeTruthy();
    expect(peakPath.getAttribute('d')).toContain('12 9');
    expect(peak.container.querySelectorAll('rect').length).toBe(2);
    expect(steps.container.querySelectorAll('rect').length).toBeGreaterThanOrEqual(5);
    expect(steps.container.querySelector('path')).toBeNull();
  });
});
