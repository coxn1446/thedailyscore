const { expandSonglessRows, filterCategoryRows } = require('../../server/services/scoreService');

describe('filterCategoryRows', () => {
  const rows = [
    { slug: 'songless', category: 'top-hits', user_id: 1 },
    { slug: 'songless', category: 'pop', user_id: 2 },
    { slug: 'songless', category: 'rock', user_id: 3 },
    { slug: 'wordle', category: '', user_id: 4 },
  ];

  test('keeps Top Hits Songless by default', () => {
    expect(filterCategoryRows(rows).map((row) => row.user_id)).toEqual([1, 4]);
  });

  test('keeps the chosen Songless category', () => {
    expect(filterCategoryRows(rows, 'pop').map((row) => row.user_id)).toEqual([2, 4]);
  });

  test('splits one Songless score into its genres before the board filter', () => {
    const expanded = expandSonglessRows([
      {
        slug: 'songless',
        score_id: 9,
        user_id: 4,
        score: 0.1,
        genres: [
          { category: 'top-hits', score: 0.1, snippet: '🟩 [Top Hits]' },
          { category: 'pop', score: 2, snippet: '🟨 [Pop]' },
        ],
      },
    ]);
    expect(filterCategoryRows(expanded, 'pop')).toEqual([
      expect.objectContaining({ score_id: 9, category: 'pop', score: 2 }),
    ]);
  });
});
