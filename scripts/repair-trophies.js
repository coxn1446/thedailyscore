#!/usr/bin/env node
/**
 * Recompute Games in a Day from each reader's local filing time, attach
 * Games Played to the score that crossed each threshold, rebuild
 * podium seals, and award Full Desk only when at least five games were filed.
 * Other trophies stay. Run this after the Songless genre merge.
 *
 * Usage:
 *   npm run trophies:repair
 *   DB_SCHEMA=prod npm run trophies:repair
 */
require('dotenv').config();
const { initDb, closeDb } = require('../server/db');
const trophyService = require('../server/services/trophyService');

async function main() {
  await initDb();
  const result = await trophyService.repairAwards();
  console.log(
    `Trophy repair: scores=${result.scores} dayAwards=${result.dayAwards} volume=${result.volume} podium=${result.podium} sweep=${result.sweep}`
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
