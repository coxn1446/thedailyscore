jest.mock('../../server/db', () => ({
  isDbHealthy: jest.fn(() => true),
  query: jest.fn(),
}));

const { query } = require('../../server/db');
const blockQueries = require('../../server/queries/blockQueries');
const userQueries = require('../../server/queries/userQueries');
const blockService = require('../../server/services/blockService');

const users = {
  4: { user_id: 4, handle: 'ada', display_name: 'Ada', portrait_url: null, suspended: false },
  8: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null, suspended: false },
};

let blocks;

const install = () => {
  query.mockImplementation(async (sql, params) => {
    if (sql === userQueries.findById) {
      const user = users[Number(params[0])];
      return { rows: user ? [user] : [] };
    }
    if (sql === blockQueries.insertBlock) {
      const row = { blocker_id: Number(params[0]), blocked_id: Number(params[1]) };
      if (!blocks.some((item) => item.blocker_id === row.blocker_id && item.blocked_id === row.blocked_id)) {
        blocks.push(row);
      }
      return { rows: [] };
    }
    if (sql === blockQueries.deleteBlock) {
      blocks = blocks.filter((item) => !(item.blocker_id === Number(params[0]) && item.blocked_id === Number(params[1])));
      return { rows: [] };
    }
    if (sql === blockQueries.listBlocks) {
      return {
        rows: blocks
          .filter((item) => item.blocker_id === Number(params[0]))
          .map((item) => users[item.blocked_id]),
      };
    }
    throw new Error(`unexpected sql ${String(sql).slice(0, 40)}`);
  });
};

describe('blockService', () => {
  beforeEach(() => {
    blocks = [];
    install();
  });

  test('blocks another reader once and lists them until they are unblocked', async () => {
    await expect(blockService.block(4, 4)).rejects.toMatchObject({ status: 400, message: 'You cannot block yourself' });
    await expect(blockService.block(4, 99)).rejects.toMatchObject({ status: 404, message: 'Unknown account' });
    const saved = await blockService.block(4, 8);
    expect(saved).toMatchObject({ blocked: true, user: { handle: 'bea' } });
    await blockService.block(4, 8);
    expect(blocks).toHaveLength(1);
    const listed = await blockService.list(4);
    expect(listed.users.map((user) => user.handle)).toEqual(['bea']);
    const cleared = await blockService.unblock(4, 8);
    expect(cleared.blocked).toBe(false);
    expect(await blockService.list(4)).toEqual({ users: [] });
  });
});
