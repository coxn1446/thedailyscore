import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sendBeacon } from '../helpers/beacon';
import { bindElementTracker, resetElementTrackerForTests } from '../helpers/elementTracker';

jest.mock('../helpers/beacon', () => ({
  sendBeacon: jest.fn(),
}));

describe('element tracker', () => {
  beforeEach(() => {
    sendBeacon.mockClear();
    resetElementTrackerForTests();
    global.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
      }

      observe(node) {
        this.callback([{ isIntersecting: true, intersectionRatio: 1, target: node }]);
      }

      unobserve() {}

      disconnect() {}
    };
  });

  afterEach(() => {
    delete global.IntersectionObserver;
  });

  test('records one impression and a click that keeps the score', async () => {
    const user = userEvent.setup();
    render(
      <button type="button" data-track="Copy score" data-track-game="wordle" data-track-score="42">
        Copy
      </button>
    );
    const release = bindElementTracker();
    expect(sendBeacon).toHaveBeenCalledWith({
      event: 'element_impression',
      element: 'Copy score',
      game_slug: 'wordle',
      score_id: '42',
    });
    sendBeacon.mockClear();
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(sendBeacon).toHaveBeenCalledWith({
      event: 'element_click',
      element: 'Copy score',
      game_slug: 'wordle',
      score_id: '42',
    });
    sendBeacon.mockClear();
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(sendBeacon.mock.calls[0][0].event).toBe('element_click');
    release();
  });
});
