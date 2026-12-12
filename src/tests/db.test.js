jest.mock('pg', () => ({
  Pool: jest.fn(() => ({
    on: jest.fn(),
    query: jest.fn(),
    connect: jest.fn(),
    end: jest.fn(() => Promise.resolve()),
  })),
}));

const { Pool } = require('pg');
const db = require('../../server/db');

const pool = () => Pool.mock.results.at(-1).value;

const drop = () => new Error('Connection terminated unexpectedly');

describe('database pool', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await db.closeDb();
    await db.initDb();
    const current = pool();
    current.query.mockReset();
    current.query.mockResolvedValue({ rows: [{ ok: 1 }] });
    current.connect.mockReset();
  });

  test('keeps serving after an idle connection drops', () => {
    const onError = pool().on.mock.calls.find(([event]) => event === 'error')[1];
    onError(drop());
    expect(db.isDbHealthy()).toBe(true);
  });

  test('retries a query once when the connection drops', async () => {
    pool().query.mockRejectedValueOnce(drop());
    pool().query.mockResolvedValueOnce({ rows: [{ score_id: 1 }] });

    await expect(db.query('SELECT 1', [])).resolves.toEqual({ rows: [{ score_id: 1 }] });
    expect(pool().query).toHaveBeenCalledTimes(2);
  });

  test('does not retry a query that failed for another reason', async () => {
    pool().query.mockRejectedValueOnce(new Error('syntax error'));

    await expect(db.query('SELECT 1')).rejects.toThrow('syntax error');
    expect(pool().query).toHaveBeenCalledTimes(1);
  });

  test('retries a transaction once when the connection drops', async () => {
    const client = {
      query: jest.fn()
        .mockRejectedValueOnce(drop())
        .mockResolvedValue({ rows: [] }),
      release: jest.fn(),
    };
    pool().connect.mockResolvedValue(client);
    const work = jest.fn(async () => 'saved');

    await expect(db.withTransaction(work)).resolves.toBe('saved');
    expect(pool().connect).toHaveBeenCalledTimes(2);
    expect(work).toHaveBeenCalledTimes(1);
  });

  test('does not retry a transaction that failed inside the callback', async () => {
    const client = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
      release: jest.fn(),
    };
    pool().connect.mockResolvedValue(client);

    await expect(db.withTransaction(async () => {
      throw new Error('conflict');
    })).rejects.toThrow('conflict');
    expect(pool().connect).toHaveBeenCalledTimes(1);
  });
});
