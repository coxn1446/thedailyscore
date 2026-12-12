export const SONGLESS_VIEWS = [
  { id: 'all', label: 'All' },
  { id: 'top-hits', label: 'Top Hits' },
  { id: 'pop', label: 'Pop' },
  { id: 'rock', label: 'Rock' },
  { id: 'hip-hop', label: 'Hip Hop' },
  { id: 'edm', label: 'EDM' },
];

const LIST_IDS = ['top-hits', 'pop', 'rock', 'hip-hop', 'edm'];
const GIVE_UP_POINTS = 13;
const MISSING_POINTS = 20;
const POINT_HUNDREDTHS = new Map([
  [10, 1],
  [50, 2],
  [200, 3],
  [800, 5],
  [1500, 7],
  [1600, GIVE_UP_POINTS],
]);

export const songlessPoints = (score) => {
  const hundredths = Math.round(Number(score) * 100);
  return POINT_HUNDREDTHS.get(hundredths) ?? GIVE_UP_POINTS;
};

export const songlessTally = (genres) => {
  const byId = new Map();
  for (const genre of genres || []) {
    const id = genre?.category;
    if (!LIST_IDS.includes(id) || byId.has(id)) continue;
    byId.set(id, songlessPoints(genre.score));
  }
  const points = LIST_IDS.reduce(
    (sum, id) => sum + (byId.has(id) ? byId.get(id) : MISSING_POINTS),
    0
  );
  return { points, filed: byId.size };
};
