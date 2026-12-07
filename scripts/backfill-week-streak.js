#!/usr/bin/env node
/**
 * Rebuild Seven Straight from each reader's local filing days.
 * Other trophies stay. One row per Monday week, on the post that
 * filed the seventh day of that week.
 *
 * Usage:
 *   npm run trophies:week
 *   DB_SCHEMA=prod npm run trophies:week
 */
require('dotenv').config();
const { initDb, closeDb } = require('../server/db');
const trophyService = require('../server/services/trophyService');

async function main() {
  await initDb();
  const result = await trophyService.backfillWeekStreak();
  console.log(`Seven Straight: scores=${result.scores} awards=${result.awards}`);
}

main()
  .catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb().catch(() => {});
  });
