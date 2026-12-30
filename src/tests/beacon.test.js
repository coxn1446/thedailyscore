import {
  buildPayload,
  noteEntry,
  resetBeaconForTests,
  sendBeacon,
  setBeaconUser,
  surfaceOf,
} from '../helpers/beacon';

describe('beacon', () => {
  beforeEach(() => {
    resetBeaconForTests();
    localStorage.clear();
    delete process.env.VITE_ANALYTICS_URL;
  });

  test('a guest payload names the gate and leaves the paste out', () => {
    const payload = buildPayload({ event: 'element_click', element: 'Gate Hit', gate: 'like', paste: 'Wordle 1 4/6' });
    expect(payload.event).toBe('element_click');
    expect(payload.element).toBe('Gate Hit');
    expect(payload.gate).toBe('like');
    expect(payload.paste).toBeUndefined();
    expect(payload.user_id).toBeUndefined();
    expect(payload.has_handle).toBeUndefined();
    expect(payload.client_id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  test('a profile payload carries the account number and not the handle', () => {
    setBeaconUser({ user_id: 4, handle: 'will' });
    const payload = buildPayload({ event: 'element_click', element: 'Score Posted', score_id: 9 });
    expect(payload.element).toBe('Score Posted');
    expect(payload.user_id).toBe(4);
    expect(payload.has_handle).toBe(true);
    expect(payload.handle).toBeUndefined();
    expect(payload.score_id).toBe(9);
    expect(payload.source).toBe('daily_score');
  });

  test('an account without a handle is not a profile', () => {
    setBeaconUser({ user_id: 4, handle: null });
    const payload = buildPayload({ event: 'screen_view', route: '/register' });
    expect(payload.user_id).toBe(4);
    expect(payload.has_handle).toBe(false);
  });

  test('a push entry is attached once', () => {
    noteEntry({ arrival: 'push', arrival_path: '/post/42' });
    const first = buildPayload({ event: 'screen_view' });
    const second = buildPayload({ event: 'screen_view' });
    expect(first.arrival).toBe('push');
    expect(first.arrival_path).toBe('/post/42');
    expect(second.arrival).toBeUndefined();
  });

  test('surface uses the iOS app and the 1024px query', () => {
    expect(surfaceOf({ native: true, platform: 'ios', wide: true })).toBe('ios_app');
    expect(surfaceOf({ native: false, platform: 'web', wide: true })).toBe('desktop_site');
    expect(surfaceOf({ native: false, platform: 'web', wide: false })).toBe('mobile_site');
  });

  test('a visit end and a product action name the event and leave the paste out', () => {
    ['visit_ended', 'bug_reported', 'game_requested', 'feature_requested'].forEach((event) => {
      const payload = buildPayload({ event, paste: 'Wordle 1 4/6' });
      expect(payload.event).toBe(event);
      expect(payload.paste).toBeUndefined();
      expect(payload.client_id).toMatch(/^[0-9a-f-]{36}$/i);
    });
    const opened = buildPayload({ event: 'element_click', element: 'Game Opened', game_slug: 'wordle', paste: 'Wordle 1 4/6' });
    expect(opened.event).toBe('element_click');
    expect(opened.element).toBe('Game Opened');
    expect(opened.game_slug).toBe('wordle');
    expect(opened.paste).toBeUndefined();
  });

  test('a failed beacon does not throw', () => {
    process.env.VITE_ANALYTICS_URL = 'http://127.0.0.1:9';
    const original = global.fetch;
    global.fetch = jest.fn(() => Promise.reject(new Error('down')));
    expect(() => sendBeacon({ event: 'screen_view', paste: 'Wordle' })).not.toThrow();
    global.fetch = original;
  });
});
