import { portraitInitial } from '../helpers/portrait';

describe('portraitInitial', () => {
  test('uses the first letter of a name', () => {
    expect(portraitInitial('Will')).toBe('W');
    expect(portraitInitial('  bea')).toBe('B');
  });

  test('keeps a leading emoji intact', () => {
    expect(portraitInitial('🦙')).toBe('🦙');
    expect(portraitInitial('🦙 Wilson')).toBe('🦙');
  });

  test('keeps a flag or joined emoji together', () => {
    expect(portraitInitial('🇺🇸')).toBe('🇺🇸');
    expect(portraitInitial('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦');
  });

  test('returns empty for a missing name', () => {
    expect(portraitInitial('')).toBe('');
    expect(portraitInitial(null)).toBe('');
  });
});
