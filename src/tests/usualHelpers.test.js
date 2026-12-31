import { guestUsual, usualCaption, usualDeck, usualMark } from '../helpers/usualHelpers';
import { clearGuest, fileGuestScore } from '../helpers/guestCache';

const mapTap = (score, playedOn, puzzle) => ({
  game: {
    slug: 'map-tap',
    name: 'Map Tap',
    rank_basis: 'score',
    sort_direction: 'higher',
  },
  puzzle_number: puzzle,
  score,
  guesses: null,
  solved: true,
  played_on: playedOn,
  snippet: '',
});

describe('usualHelpers', () => {
  afterEach(() => {
    clearGuest();
  });

  test('writes the mock captions and deck', () => {
    expect(usualMark({ rank_basis: 'score', slug: 'map-tap', score: 874 })).toBe('874');
    expect(usualMark({ rank_basis: 'guesses', guesses: 4, solved: true, guess_cap: 6 })).toBe('4/6');
    expect(usualCaption({
      name: 'Map Tap',
      rank_basis: 'score',
      outcome: 'better',
      usual: 802,
      delta: 72,
    })).toBe("Your usual is 802. That's 72 better.");
    expect(usualCaption({
      name: 'Wordle',
      rank_basis: 'guesses',
      outcome: 'better',
      usual: 4.5,
      delta: 0.5,
    })).toBe('Your usual is 4.5 guesses. Half a guess better.');
    expect(usualCaption({
      name: 'Redactle',
      rank_basis: 'guesses',
      outcome: 'better',
      usual: 47,
      delta: 45,
      personal_best: true,
    })).toBe("Your usual is 47 guesses. Best you've ever done.");
    expect(usualDeck([
      { outcome: 'better' },
      { outcome: 'better' },
      { outcome: 'better' },
    ])).toBe('Better than usual in all three.');
    expect(usualDeck([{ outcome: 'better' }])).toBe('Better than usual.');
    expect(usualDeck([{ outcome: 'worse' }])).toBe('Worse than usual.');
    expect(usualMark({ slug: 'travle', rank_basis: 'score', score: null, solved: false })).toBe('X');
    expect(usualCaption({
      slug: 'travle',
      name: 'Travle',
      rank_basis: 'score',
      outcome: 'worse',
      usual: 1.5,
      solved: false,
    })).toBe("Your usual is 1.5. That's a miss.");
  });

  test('builds a guest usual from scores on this device', () => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    fileGuestScore('Map Tap 1', mapTap(802, '2026-12-01', 1));
    fileGuestScore('Map Tap 2', mapTap(874, today, 2));
    const payload = guestUsual();
    expect(payload.games).toHaveLength(1);
    expect(payload.games[0]).toEqual(expect.objectContaining({
      slug: 'map-tap',
      outcome: 'better',
      usual: 802,
      personal_best: true,
    }));
  });
});
