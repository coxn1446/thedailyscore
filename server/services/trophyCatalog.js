const GLOBAL_IDS = ['first_filing', 'daily_sweep', 'week_streak_7', 'polyglot_5'];

const METALS = ['gold', 'silver', 'bronze'];

const KIND_TITLES = {
  first_filing: 'First Edition',
  daily_sweep: 'Full Desk',
  week_streak_7: 'Seven Straight',
  polyglot_5: '5 Games Played Today',
  new_high: 'New High',
  podium: 'Podium',
};

const KIND_DESCRIPTIONS = {
  first_filing: 'First score filed.',
  daily_sweep: 'Filed every game you play in one day.',
  week_streak_7: 'Filed on seven days in a row.',
  polyglot_5: 'Filed five scores in one day.',
  new_high_gold: 'Your best score in this game.',
  new_high_silver: 'Your second-best score in this game.',
  new_high_bronze: 'Your third-best score in this game.',
  podium_gold: 'Finished first globally for a day.',
  podium_silver: 'Finished second globally for a day.',
  podium_bronze: 'Finished third globally for a day.',
};

const METAL_FROM_PLACE = { 1: 'gold', 2: 'silver', 3: 'bronze' };

const REPEATABLE = new Set([
  'daily_sweep',
  'new_high_gold',
  'new_high_silver',
  'new_high_bronze',
]);

const parseTrophyId = (trophyId) => {
  const id = String(trophyId || '');
  const metalMatch = id.match(/^(new_high|podium)_(gold|silver|bronze)$/);
  if (metalMatch) return { kind: metalMatch[1], metal: metalMatch[2] };
  return { kind: id, metal: null };
};

const metalTrophyId = (kind, place) => {
  const metal = METAL_FROM_PLACE[place];
  if (!metal || (kind !== 'new_high' && kind !== 'podium')) return null;
  return `${kind}_${metal}`;
};

const titleFor = (trophyId, gameName = null) => {
  const { kind, metal } = parseTrophyId(trophyId);
  const base = KIND_TITLES[kind] || trophyId;
  const withMetal = metal
    ? `${metal.charAt(0).toUpperCase()}${metal.slice(1)} ${base}`
    : base;
  return gameName ? `${withMetal} · ${gameName}` : withMetal;
};

const descriptionFor = (trophyId) => KIND_DESCRIPTIONS[trophyId] || '';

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
  };
};

module.exports = {
  GLOBAL_IDS,
  METALS,
  KIND_TITLES,
  KIND_DESCRIPTIONS,
  METAL_FROM_PLACE,
  REPEATABLE,
  parseTrophyId,
  metalTrophyId,
  titleFor,
  descriptionFor,
  present,
  IDS: [
    ...GLOBAL_IDS,
    'new_high_gold',
    'new_high_silver',
    'new_high_bronze',
    'podium_gold',
    'podium_silver',
    'podium_bronze',
  ],
};
