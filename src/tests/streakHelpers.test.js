import { fetchStreaks, streakLabel } from '../helpers/streakHelpers';

describe('streakHelpers', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ streaks: [] }) }));
  });

  test('loads streaks for the current scope', async () => {
    await fetchStreaks({ scope: 'friends', tz: 'UTC' });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/streaks?scope=friends&tz=UTC',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  test('names a one-day filing and a longer streak', () => {
    expect(streakLabel(1)).toBe('1 day');
    expect(streakLabel(45)).toBe('45 days');
  });
});
