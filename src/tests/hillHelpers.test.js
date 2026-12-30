import { fetchHill, streakLabel } from '../helpers/hillHelpers';

describe('hillHelpers', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ kings: [] }) }));
  });

  test('loads kings for the current scope', async () => {
    await fetchHill({ scope: 'friends', tz: 'UTC' });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/hill?scope=friends&tz=UTC',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  test('names a one-day reign and a longer streak', () => {
    expect(streakLabel(1)).toBe('1 day');
    expect(streakLabel(4)).toBe('4 days');
  });
});
