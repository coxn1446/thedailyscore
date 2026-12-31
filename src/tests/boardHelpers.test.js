import { groupByRank } from '../helpers/boardHelpers';

describe('boardHelpers', () => {
  test('groups consecutive shared ranks onto one line', () => {
    expect(groupByRank([
      { rank: 1, user_id: 1 },
      { rank: 1, user_id: 2 },
      { rank: 3, user_id: 3 },
    ])).toEqual([
      { rank: 1, players: [{ rank: 1, user_id: 1 }, { rank: 1, user_id: 2 }] },
      { rank: 3, players: [{ rank: 3, user_id: 3 }] },
    ]);
  });
});
