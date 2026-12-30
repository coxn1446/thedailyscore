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

const jsonColumns = async (client, schema, table) => {
  const types = await client.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2 AND data_type IN ('json', 'jsonb')`,
    [schema, table]
  );
  return new Set(types.rows.map((row) => row.column_name));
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
  const selected = await client.query(`SELECT * FROM prod.${quoteIdent(table)}`);
  if (!selected.rows.length) {
    console.log(`  ${table}: 0`);
    return 0;
  }
  const columns = Object.keys(selected.rows[0]);
  const json = await jsonColumns(client, 'prod', table);
  const colSql = columns.map(quoteIdent).join(', ');
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
  const insert = `INSERT INTO qa.${quoteIdent(table)} (${colSql}) VALUES (${placeholders})`;
  for (const row of selected.rows) {
    await client.query(insert, columns.map((column) => {
      const value = row[column];
      if (json.has(column) && value != null && typeof value === 'object') return JSON.stringify(value);
      return value;
    }));
  }
  console.log(`  ${table}: ${selected.rows.length}`);
  return selected.rows.length;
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
    if (truncate.length) {
      await client.query(`TRUNCATE TABLE ${truncate.join(', ')} RESTART IDENTITY CASCADE`);
    }
    console.log('Copying prod → qa');
    for (const table of TABLES) {
      await copyTable(client, table);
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
