#!/usr/bin/env node
/**
 * Copy prod schema data into qa on shared Cloud SQL.
 *
 * Skips device_tokens (and session) so QA pushes do not reuse prod APNs/FCM
 * tokens and double-deliver to the same phone.
 *
 * Requires Cloud SQL Auth Proxy on localhost:5433 (or set PGHOST/PGPORT).
 *
 *   node scripts/copy-prod-to-qa.js
 */

const { Client } = require('pg');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const TABLES = [
  'users',
  'games',
  'groups',
  'group_members',
  'group_games',
  'parlors',
  'scores',
  'score_publications',
  'score_likes',
  'score_comments',
  'comment_likes',
  'comment_reports',
  'comment_mentions',
  'score_mentions',
  'parlor_messages',
  'parlor_reactions',
  'parlor_reads',
  'friendships',
  'user_blocks',
  'user_games',
  'notifications',
  'game_requests',
  'feature_requests',
  'bug_reports',
  'developer_support_requests',
  'developer_support_messages',
  'user_trophies',
  'oauth_clients',
  'oauth_grants',
  'oauth_authorization_codes',
  'oauth_tokens',
  'tiktok_posts',
  'product_updates',
  'news_stories',
  'news_likes',
  'news_comments',
  'news_comment_likes',
  'news_top_notices',
];

const TRUNCATE = [
  ...TABLES,
  'device_tokens',
  'session',
];

const SKIP = ['device_tokens', 'session'];

const SERIALS = [
  ['users', 'user_id'],
  ['games', 'game_id'],
  ['scores', 'score_id'],
  ['score_comments', 'comment_id'],
  ['friendships', 'friendship_id'],
  ['notifications', 'notification_id'],
  ['game_requests', 'request_id'],
  ['feature_requests', 'feature_request_id'],
  ['bug_reports', 'bug_report_id'],
  ['developer_support_requests', 'support_request_id'],
  ['developer_support_messages', 'message_id'],
  ['oauth_grants', 'grant_id'],
  ['device_tokens', 'device_token_id'],
  ['product_updates', 'update_id'],
  ['news_comments', 'comment_id'],
];

const config = {
  user: process.env.PGUSER || process.env.DB_USER || 'postgres',
  password: process.env.PGPASSWORD || process.env.DB_PASSWORD,
  database: process.env.PGDATABASE || process.env.DB_DATABASE || 'thedailyscore',
  host: process.env.PGHOST || '127.0.0.1',
  port: Number(process.env.PGPORT || 5433),
};

if (!config.password) {
  console.error('Set PGPASSWORD or DB_PASSWORD (or export from Secret Manager).');
  process.exit(1);
}

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

const tableExists = async (client, schema, table) => {
  const present = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2`,
    [schema, table]
  );
  return present.rowCount > 0;
};

const tableColumns = async (client, schema, table) => {
  const columns = await client.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2
     ORDER BY ordinal_position`,
    [schema, table]
  );
  return columns.rows.map((row) => row.column_name);
};

const resetSerial = async (client, table, column) => {
  if (!(await tableExists(client, 'qa', table))) return;
  const sequence = await client.query('SELECT pg_get_serial_sequence($1, $2) AS seq', [`qa.${table}`, column]);
  const seq = sequence.rows[0]?.seq;
  if (!seq) return;
  const max = await client.query(
    `SELECT COALESCE(MAX(${quoteIdent(column)}), 1) AS max FROM qa.${quoteIdent(table)}`
  );
  const empty = Number(max.rows[0].max) === 1
    && !(await client.query(`SELECT 1 FROM qa.${quoteIdent(table)} LIMIT 1`)).rowCount;
  await client.query('SELECT setval($1::regclass, $2, $3)', [seq, empty ? 1 : max.rows[0].max, !empty]);
};

const copyTable = async (client, table) => {
  if (!(await tableExists(client, 'prod', table))) {
    console.log(`  ${table}: skipped (not on prod)`);
    return 0;
  }
  if (!(await tableExists(client, 'qa', table))) {
    console.log(`  ${table}: skipped (not on qa)`);
    return 0;
  }
  const qaColumns = new Set(await tableColumns(client, 'qa', table));
  const columns = (await tableColumns(client, 'prod', table)).filter((column) => qaColumns.has(column));
  if (!columns.length) {
    console.log(`  ${table}: skipped (no shared columns)`);
    return 0;
  }
  const colSql = columns.map(quoteIdent).join(', ');
  const inserted = await client.query(
    `INSERT INTO qa.${quoteIdent(table)} (${colSql}) SELECT ${colSql} FROM prod.${quoteIdent(table)}`
  );
  console.log(`  ${table}: ${inserted.rowCount}`);
  return inserted.rowCount;
};

const main = async () => {
  const client = new Client(config);
  await client.connect();
  try {
    const truncate = [];
    for (const table of TRUNCATE) {
      if (await tableExists(client, 'qa', table)) truncate.push(`qa.${quoteIdent(table)}`);
    }
    await client.query('BEGIN');
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    if (truncate.length) {
      await client.query(`TRUNCATE TABLE ${truncate.join(', ')} RESTART IDENTITY CASCADE`);
    }
    console.log('Copying prod → qa');
    for (const table of TABLES) {
      await copyTable(client, table);
    }
    const qaHasGameCreatedAt = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'qa' AND table_name = 'games' AND column_name = 'created_at'`
    );
    const prodHasGameCreatedAt = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'prod' AND table_name = 'games' AND column_name = 'created_at'`
    );
    if (qaHasGameCreatedAt.rowCount && !prodHasGameCreatedAt.rowCount) {
      await client.query(`UPDATE qa.games SET created_at = TIMESTAMPTZ '2020-01-01 00:00:00+00'`);
    }
    for (const [table, column] of SERIALS) {
      await resetSerial(client, table, column);
    }
    await client.query('COMMIT');
    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM qa.users) AS users,
        (SELECT COUNT(*)::int FROM qa.scores) AS scores,
        (SELECT COUNT(*)::int FROM qa.device_tokens) AS device_tokens,
        (SELECT COUNT(*)::int FROM qa.session) AS sessions
    `);
    console.log(counts.rows[0]);
    console.log(`Copied prod → qa. ${SKIP.join(' and ')} were left empty.`);
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
