#!/usr/bin/env node
/**
 * Copy prod schema data from shared Cloud SQL into local public.
 *
 * Skips device_tokens and session. Does not copy user_trophies — rebuild with
 * `npm run trophies:backfill` after the copy so local awards match current rules.
 *
 * Requires Cloud SQL Auth Proxy on localhost:5433 (or set REMOTE_PG*).
 *
 *   export PGPASSWORD="$(gcloud secrets versions access latest --secret=DB_PASSWORD --project=thedailyscore-528401)"
 *   node scripts/copy-prod-to-local.js
 *   npm run trophies:backfill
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
  'user_trophies',
];

const remoteConfig = {
  user: process.env.REMOTE_PGUSER || process.env.PGUSER || process.env.DB_USER || 'postgres',
  password: process.env.PGPASSWORD || process.env.DB_PASSWORD,
  database: process.env.REMOTE_PGDATABASE || process.env.PGDATABASE || process.env.DB_DATABASE || 'thedailyscore',
  host: process.env.REMOTE_PGHOST || '127.0.0.1',
  port: Number(process.env.REMOTE_PGPORT || 5433),
};

const localConfig = {
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_DATABASE || 'thedailyscore',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
};

if (!remoteConfig.password) {
  console.error('Set PGPASSWORD (Cloud SQL) via Secret Manager, or DB_PASSWORD for both ends.');
  process.exit(1);
}

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

const resetSerial = async (client, table, column) => {
  const sequence = await client.query('SELECT pg_get_serial_sequence($1, $2) AS seq', [`public.${table}`, column]);
  const seq = sequence.rows[0]?.seq;
  if (!seq) return;
  await client.query(
    `SELECT setval($1::regclass, COALESCE((SELECT MAX(${quoteIdent(column)}) FROM ${quoteIdent(table)}), 1))`,
    [seq]
  );
};

const tableExists = async (client, schema, table) => {
  const present = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2`,
    [schema, table]
  );
  return present.rowCount > 0;
};

const jsonColumns = async (remote, table) => {
  const types = await remote.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'prod' AND table_name = $1 AND data_type IN ('json', 'jsonb')`,
    [table]
  );
  return new Set(types.rows.map((row) => row.column_name));
};

const copyTable = async (remote, local, table) => {
  if (!(await tableExists(remote, 'prod', table))) {
    console.log(`  ${table}: skipped (not on prod)`);
    return 0;
  }
  if (!(await tableExists(local, 'public', table))) {
    console.log(`  ${table}: skipped (not on local)`);
    return 0;
  }
  const selected = await remote.query(`SELECT * FROM prod.${quoteIdent(table)}`);
  if (!selected.rows.length) {
    console.log(`  ${table}: 0`);
    return 0;
  }
  const columns = Object.keys(selected.rows[0]);
  const json = await jsonColumns(remote, table);
  const colSql = columns.map(quoteIdent).join(', ');
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
  const insert = `INSERT INTO ${quoteIdent(table)} (${colSql}) VALUES (${placeholders})`;
  for (const row of selected.rows) {
    await local.query(insert, columns.map((column) => {
      const value = row[column];
      if (json.has(column) && value != null && typeof value === 'object') return JSON.stringify(value);
      return value;
    }));
  }
  console.log(`  ${table}: ${selected.rows.length}`);
  return selected.rows.length;
};

const main = async () => {
  const remote = new Client(remoteConfig);
  const local = new Client(localConfig);
  await remote.connect();
  await local.connect();
  try {
    await remote.query('SET search_path TO prod, public');
    await local.query('SET search_path TO public');
    const truncate = [];
    for (const table of TRUNCATE) {
      if (!(await tableExists(local, 'public', table))) continue;
      const alwaysClear = table === 'device_tokens' || table === 'session' || table === 'user_trophies';
      if (alwaysClear || (await tableExists(remote, 'prod', table))) {
        truncate.push(`public.${quoteIdent(table)}`);
      }
    }
    await local.query('BEGIN');
    if (truncate.length) {
      await local.query(`TRUNCATE TABLE ${truncate.join(', ')} RESTART IDENTITY CASCADE`);
    }
    console.log('Copying prod → local public');
    for (const table of TABLES) {
      await copyTable(remote, local, table);
    }
    const localHasGameCreatedAt = await local.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'games' AND column_name = 'created_at'`
    );
    const prodHasGameCreatedAt = await remote.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'prod' AND table_name = 'games' AND column_name = 'created_at'`
    );
    if (localHasGameCreatedAt.rowCount && !prodHasGameCreatedAt.rowCount) {
      await local.query(`UPDATE games SET created_at = TIMESTAMPTZ '2020-01-01 00:00:00+00'`);
    }
    await resetSerial(local, 'users', 'user_id');
    await resetSerial(local, 'scores', 'score_id');
    await resetSerial(local, 'games', 'game_id');
    await resetSerial(local, 'friendships', 'friendship_id');
    await resetSerial(local, 'notifications', 'notification_id');
    await resetSerial(local, 'score_comments', 'comment_id');
    await resetSerial(local, 'bug_reports', 'bug_report_id');
    await resetSerial(local, 'game_requests', 'request_id');
    await resetSerial(local, 'feature_requests', 'feature_request_id');
    await resetSerial(local, 'developer_support_requests', 'support_request_id');
    await resetSerial(local, 'developer_support_messages', 'message_id');
    await resetSerial(local, 'oauth_grants', 'grant_id');
    await local.query('COMMIT');
    const counts = await local.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM scores) AS scores,
        (SELECT COUNT(*)::int FROM user_trophies) AS trophies
    `);
    console.log(counts.rows[0]);
    console.log('Copied prod → local. user_trophies left empty — run npm run trophies:backfill');
  } catch (err) {
    try { await local.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    await remote.end().catch(() => {});
    await local.end().catch(() => {});
  }
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
