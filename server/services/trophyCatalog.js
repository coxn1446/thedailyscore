const FILED_THRESHOLDS = [1, 10, 100, 250, 1000];

const DAY_IDS = ['day_games_bronze', 'day_games_silver', 'day_games_gold'];

const FILED_IDS = FILED_THRESHOLDS.map((count) => `filed_${count}`);

const GAME_FILED_IDS = FILED_THRESHOLDS.map((count) => `game_filed_${count}`);

const GLOBAL_IDS = [
  'first_filing',
  'daily_sweep',
  'week_streak_7',
  ...DAY_IDS,
  ...FILED_IDS,
];

const METALS = ['gold', 'silver', 'bronze'];

const DAY_COUNT = { bronze: 3, silver: 5, gold: 10 };

const KIND_TITLES = {
  first_filing: 'First Edition',
  daily_sweep: 'Full Desk',
  week_streak_7: 'Seven Straight',
  day_games: 'Games in a Day',
  new_high: 'New High',
  podium: 'Podium',
};

const descriptions = {
  first_filing: 'First score filed.',
  daily_sweep: 'Filed every game you play in one day, at least five.',
  week_streak_7: 'At least one game on every day of a week.',
  day_games_bronze: 'Filed 3 games in one day.',
  day_games_silver: 'Filed 5 games in one day.',
  day_games_gold: 'Filed 10 games in one day.',
  new_high_gold: 'Your best score in this game.',
  new_high_silver: 'Your second-best score in this game.',
  new_high_bronze: 'Your third-best score in this game.',
  podium_gold: 'Finished first globally for a day.',
  podium_silver: 'Finished second globally for a day.',
  podium_bronze: 'Finished third globally for a day.',
};

FILED_THRESHOLDS.forEach((count) => {
  const games = count === 1 ? '1 score' : `${count} scores`;
  descriptions[`filed_${count}`] = `Filed ${games}.`;
  descriptions[`game_filed_${count}`] = `Filed ${games} in this game.`;
});

const METAL_FROM_PLACE = { 1: 'gold', 2: 'silver', 3: 'bronze' };

const REPEATABLE = new Set([
  'daily_sweep',
  'new_high_gold',
  'new_high_silver',
  'new_high_bronze',
]);

const parseTrophyId = (trophyId) => {
  const id = String(trophyId || '');
  const metalMatch = id.match(/^(new_high|podium|day_games)_(gold|silver|bronze)$/);
  if (metalMatch) return { kind: metalMatch[1], metal: metalMatch[2], count: null };
  const filed = id.match(/^(filed|game_filed)_(\d+)$/);
  if (filed) return { kind: filed[1], metal: null, count: Number(filed[2]) };
  return { kind: id, metal: null, count: null };
};

const metalTrophyId = (kind, place) => {
  const metal = METAL_FROM_PLACE[place];
  if (!metal || (kind !== 'new_high' && kind !== 'podium')) return null;
  return `${kind}_${metal}`;
};

const filedTrophyId = (count) => (FILED_THRESHOLDS.includes(count) ? `filed_${count}` : null);

const gameFiledTrophyId = (count) => (FILED_THRESHOLDS.includes(count) ? `game_filed_${count}` : null);

const titleFor = (trophyId, gameName = null) => {
  const { kind, metal, count } = parseTrophyId(trophyId);
  let base = KIND_TITLES[kind] || trophyId;
  if (kind === 'day_games' && metal) {
    base = `${metal.charAt(0).toUpperCase()}${metal.slice(1)} Games in a Day`;
  } else if (kind === 'filed' && count) {
    base = count === 1 ? '1 Game Played' : `${count} Games Played`;
  } else if (kind === 'game_filed' && count) {
    base = count === 1 ? '1 Game' : `${count} Games`;
  } else if (metal) {
    base = `${metal.charAt(0).toUpperCase()}${metal.slice(1)} ${base}`;
  }
  return gameName ? `${base} · ${gameName}` : base;
};

const descriptionFor = (trophyId) => descriptions[trophyId] || '';

const present = (row) => {
  if (!row) return null;
  const gameId = row.game_id == null ? null : Number(row.game_id);
  const gameName = row.game_name || null;
  const gameSlug = row.game_slug || null;
  const { kind, metal } = parseTrophyId(row.trophy_id);
  return {
    trophy_id: row.trophy_id,
    kind,
    metal,
    title: titleFor(row.trophy_id, gameName),
    description: descriptionFor(row.trophy_id),
    awarded_at: row.awarded_at instanceof Date
      ? row.awarded_at.toISOString()
      : row.awarded_at
        ? new Date(row.awarded_at).toISOString()
        : null,
    source_score_id: row.source_score_id == null ? null : Number(row.source_score_id),
    award_count: Math.max(1, Number(row.award_count) || 1),
    game_id: gameId,
    game_slug: gameSlug,
    game_name: gameName,
    played_on: row.played_on
      ? String(row.played_on).slice(0, 10)
      : null,
  };
};

module.exports = {
  GLOBAL_IDS,
  DAY_IDS,
  FILED_IDS,
  GAME_FILED_IDS,
  FILED_THRESHOLDS,
  DAY_COUNT,
  METALS,
  IDS: [
    ...GLOBAL_IDS,
    ...GAME_FILED_IDS,
    'new_high_gold',
    'new_high_silver',
    'new_high_bronze',
    'podium_gold',
    'podium_silver',
    'podium_bronze',
  ],
  REPEATABLE,
  parseTrophyId,
  metalTrophyId,
  filedTrophyId,
  gameFiledTrophyId,
  titleFor,
  descriptionFor,
  present,
};
