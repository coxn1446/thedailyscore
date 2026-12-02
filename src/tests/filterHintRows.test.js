const { filterHintRows } = require('../../server/services/scoreService');

describe('filterHintRows', () => {
  const rows = [
    { slug: 'redactle', hints: 0, user_id: 1 },
    { slug: 'redactle', hints: 3, user_id: 2 },
    { slug: 'semantle', hints: null, user_id: 3 },
    { slug: 'semantle', hints: 1, user_id: 4 },
    { slug: 'wordle', hints: null, user_id: 5 },
  ];

  test('keeps no-hint Redactle and Semantle by default', () => {
    expect(filterHintRows(rows).map((row) => row.user_id)).toEqual([1, 3, 5]);
  });

  test('keeps hinted Redactle and Semantle when used', () => {
    expect(filterHintRows(rows, 'used').map((row) => row.user_id)).toEqual([2, 4, 5]);
  });
});
