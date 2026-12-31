import { buildScoreLines, inChartSpan, orderSeries } from '../helpers/scoreChart';

const score = (overrides) => ({
  score_id: 1,
  puzzle_number: 1,
  score: 100,
  guesses: null,
  solved: true,
  played_on: '2026-11-01',
  game: { slug: 'krillion', name: 'Krillion', rank_basis: 'score' },
  ...overrides,
});

describe('score chart', () => {
  test('scales each game from its low score to its high score across the dates', () => {
    const chart = buildScoreLines([
      score({ score_id: 1, score: 100, played_on: '2026-11-01' }),
      score({ score_id: 2, score: 300, played_on: '2026-11-03' }),
      score({
        score_id: 3,
        score: null,
        guesses: 2,
        played_on: '2026-11-01',
        puzzle_number: 10,
        game: { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guess_cap: 6 },
      }),
      score({
        score_id: 4,
        score: null,
        guesses: 6,
        played_on: '2026-11-03',
        puzzle_number: 12,
        game: { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guess_cap: 6 },
      }),
    ]);

    const krillion = chart.series.find((series) => series.slug === 'krillion');
    const wordle = chart.series.find((series) => series.slug === 'wordle');
    expect(chart.start).toBe('2026-11-01');
    expect(chart.end).toBe('2026-11-03');
    expect(krillion.points.map((point) => point.y)).toEqual([0, 1]);
    expect(wordle.points.map((point) => point.y)).toEqual([0, 1]);
    expect(wordle.points[1].label).toBe('6/6');
    expect(krillion.points[0].x).toBe(0);
    expect(krillion.points[1].x).toBe(1);
  });

  test('keeps a score in today, the Monday week, or the calendar month', () => {
    const now = new Date('2026-12-13T18:00:00Z');
    const zone = 'America/New_York';
    expect(inChartSpan('2026-12-13', 'today', zone, now)).toBe(true);
    expect(inChartSpan('2026-12-12', 'today', zone, now)).toBe(false);
    expect(inChartSpan('2026-12-07', 'week', zone, now)).toBe(true);
    expect(inChartSpan('2026-12-06', 'week', zone, now)).toBe(false);
    expect(inChartSpan('2026-12-01', 'month', zone, now)).toBe(true);
    expect(inChartSpan('2026-11-30', 'month', zone, now)).toBe(false);
    expect(inChartSpan('2026-01-01', 'all', zone, now)).toBe(true);
  });

  test('orders series by the reader game list', () => {
    const chart = buildScoreLines([
      score({ score_id: 1, score: 100 }),
      score({
        score_id: 2,
        score: null,
        guesses: 3,
        game: { slug: 'wordle', name: 'Wordle', rank_basis: 'guesses', guess_cap: 6 },
      }),
    ]);
    expect(orderSeries(chart.series, ['wordle', 'krillion']).map((series) => series.slug)).toEqual([
      'wordle',
      'krillion',
    ]);
  });
});