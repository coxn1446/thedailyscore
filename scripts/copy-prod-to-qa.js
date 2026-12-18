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

const { spawnSync } = require('child_process');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const TABLES = [
  'bug_reports',
  'comment_mentions',
  'friendships',
  'feature_requests',
  'game_requests',
  'games',
  'group_games',
  'group_members',
  'groups',
  'notifications',
  'parlor_messages',
  'parlor_reactions',
  'parlor_reads',
  'parlors',
  'score_comments',
  'comment_likes',
  'comment_reports',
  'score_likes',
  'score_publications',
  'scores',
  'user_games',
  'users',
];

const SKIP = ['device_tokens', 'session'];

const sql = `
BEGIN;

TRUNCATE TABLE
  qa.bug_reports,
  qa.comment_likes,
  qa.comment_reports,
  qa.comment_mentions,
  qa.device_tokens,
  qa.friendships,
  qa.feature_requests,
  qa.game_requests,
  qa.games,
  qa.group_games,
  qa.group_members,
  qa.groups,
  qa.notifications,
  qa.parlor_messages,
  qa.parlor_reactions,
  qa.parlor_reads,
  qa.parlors,
  qa.score_comments,
  qa.score_likes,
  qa.score_publications,
  qa.scores,
  qa.session,
  qa.user_games,
  qa.users
RESTART IDENTITY CASCADE;

${TABLES.map((table) => `INSERT INTO qa.${table} SELECT * FROM prod.${table};`).join('\n')}

-- Leave qa.device_tokens and qa.session empty on purpose (${SKIP.join(', ')}).

SELECT setval(pg_get_serial_sequence('qa.users', 'user_id'), COALESCE((SELECT MAX(user_id) FROM qa.users), 1));
SELECT setval(pg_get_serial_sequence('qa.feature_requests', 'feature_request_id'), COALESCE((SELECT MAX(feature_request_id) FROM qa.feature_requests), 1));
SELECT setval(pg_get_serial_sequence('qa.scores', 'score_id'), COALESCE((SELECT MAX(score_id) FROM qa.scores), 1));
SELECT setval(pg_get_serial_sequence('qa.games', 'game_id'), COALESCE((SELECT MAX(game_id) FROM qa.games), 1));
SELECT setval(pg_get_serial_sequence('qa.friendships', 'friendship_id'), COALESCE((SELECT MAX(friendship_id) FROM qa.friendships), 1));
SELECT setval(pg_get_serial_sequence('qa.notifications', 'notification_id'), COALESCE((SELECT MAX(notification_id) FROM qa.notifications), 1));
SELECT setval(pg_get_serial_sequence('qa.device_tokens', 'device_token_id'), 1, false);

COMMIT;

SELECT
  (SELECT COUNT(*) FROM qa.users) AS users,
  (SELECT COUNT(*) FROM qa.scores) AS scores,
  (SELECT COUNT(*) FROM qa.device_tokens) AS device_tokens,
  (SELECT COUNT(*) FROM qa.session) AS sessions;
`;

const env = {
  ...process.env,
  PGUSER: process.env.PGUSER || process.env.DB_USER || 'postgres',
  PGDATABASE: process.env.PGDATABASE || process.env.DB_DATABASE || 'thedailyscore',
  PGHOST: process.env.PGHOST || '127.0.0.1',
  PGPORT: process.env.PGPORT || '5433',
};

if (!env.PGPASSWORD && process.env.DB_PASSWORD) {
  env.PGPASSWORD = process.env.DB_PASSWORD;
}

if (!env.PGPASSWORD) {
  console.error('Set PGPASSWORD or DB_PASSWORD (or export from Secret Manager).');
  process.exit(1);
}

const result = spawnSync('psql', ['-v', 'ON_ERROR_STOP=1', '-c', sql], {
  env,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.status !== 0) {
  process.exit(result.status || 1);
}

console.log('Copied prod → qa. device_tokens and session were left empty.');
