#!/usr/bin/env node
/**
 * Rebuild user_trophies from historical scores as if awards had always run.
 * Clears existing trophy rows first, then walks each reader's scores in
 * created_at order.
 *
 * Usage:
 *   npm run trophies:backfill
 *   DB_SCHEMA=qa npm run trophies:backfill
 *   node scripts/backfill-trophies.js --keep
 */
require('dotenv').config();
const { initDb, closeDb } = require('../server/db');
const trophyService = require('../server/services/trophyService');

const keep = process.argv.includes('--keep');

async function main() {
  await initDb();
  const result = await trophyService.backfillHistorical({ clear: !keep });
  console.log(
    `Trophies backfill: users=${result.users} scores=${result.scores} awards=${result.awards} cleared=${result.cleared}`
  );
}

main()
  .catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb().catch(() => {});
  });
