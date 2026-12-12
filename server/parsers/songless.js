// Songless (lessgames.com). Seconds of audio needed; lower wins.
// #1 is 29 August 2025, so #464 is 5 December 2026.
// Five daily lists share one catalog slug; category filters the board.

const CLIP_SECONDS = [0.1, 0.5, 2, 8, 15];
const FAIL_SCORE = 16;
const PODIUM = 'all';
const MISSING_POINTS = 20;
const GIVE_UP_POINTS = 13;
const POINT_HUNDREDTHS = new Map([
  [10, 1],
  [50, 2],
  [200, 3],
  [800, 5],
  [1500, 7],
  [1600, GIVE_UP_POINTS],
]);

const CATEGORIES = [
  { id: 'top-hits', label: 'Top Hits' },
  { id: 'pop', label: 'Pop' },
  { id: 'rock', label: 'Rock' },
  { id: 'hip-hop', label: 'Hip Hop' },
  { id: 'edm', label: 'EDM' },
];

const LABEL_OF = new Map(CATEGORIES.map((row) => [row.label.toLowerCase(), row]));
const IDS = new Set(CATEGORIES.map((row) => row.id));
const DEFAULT_CATEGORY = 'top-hits';

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?less\.(gg|games)\b/i.test(line);
const isNoise = (line) => isLink(line) || /^play\b/i.test(line);

const categoryOf = (raw) => {
  const label = String(raw || '').replace(/\s+/g, ' ').trim();
  return LABEL_OF.get(label.toLowerCase()) || null;
};

const cellsOf = (line) => {
  const matches = String(line || '').match(/[🟩🟨🟥⬛⬜]/gu);
  return matches || [];
};

const scoreFromCells = (cells) => {
  if (!cells.length || cells.length > CLIP_SECONDS.length) return null;
  const green = cells.findIndex((cell) => cell === '🟩');
  if (green >= 0) {
    return { score: CLIP_SECONDS[green], solved: true };
  }
  if (cells.every((cell) => cell === '🟥' || cell === '🟨' || cell === '⬜' || cell === '⬛')) {
    return { score: FAIL_SCORE, solved: true };
  }
  return null;
};

const secondsOf = (raw) => {
  const score = Number(String(raw).replace(/,/g, ''));
  if (!Number.isFinite(score) || score < 0) return null;
  const hundredths = Math.round(score * 100);
  if (Math.abs(score * 100 - hundredths) >= 1e-6) return null;
  return hundredths / 100;
};

const SINGLE =
  /^I found the (.+?) song in ([\d.,]+) seconds?\b.*\[Songless\s+#(\d+)\]\s*$/iu;
const HEADER = /^Songless\s+#(\d+)\s*$/iu;
const GRID_LINE = /^([🟩🟨🟥⬛⬜]+)\s*\[(.+?)\]\s*$/u;

const rowOf = (category, puzzleNumber, score, solved, snippet) => ({
  slug: 'songless',
  puzzle_number: puzzleNumber,
  score,
  guesses: null,
  solved,
  category: category.id,
  snippet,
});

const parseAll = (text) => {
  const lines = String(text || '').replace(/\r\n/g, '\n').trim().split('\n');
  if (!lines.length) return null;

  const single = lines[0].trim().match(SINGLE);
  if (single) {
    const category = categoryOf(single[1]);
    const score = secondsOf(single[2]);
    const puzzleNumber = Number(single[3]);
    if (!category || score == null || !Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
    const grid = lines
      .slice(1)
      .map((line) => line.trim())
      .find((line) => cellsOf(line).length > 0);
    const snippet = [grid, `[${category.label}]`].filter(Boolean).join(' ');
    return [rowOf(category, puzzleNumber, score, true, snippet)];
  }

  const header = lines[0].trim().match(HEADER);
  if (!header) return null;
  const puzzleNumber = Number(header[1]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;

  const found = [];
  const seen = new Set();
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line || isNoise(line)) continue;
    const matched = line.match(GRID_LINE) || line.match(/^(.+?)\s*\[(.+?)\]\s*$/u);
    if (!matched) return null;
    const cells = cellsOf(matched[1]);
    const category = categoryOf(matched[2]);
    const scored = scoreFromCells(cells);
    if (!category || !scored || seen.has(category.id)) return null;
    seen.add(category.id);
    found.push(rowOf(
      category,
      puzzleNumber,
      scored.score,
      scored.solved,
      `${cells.join('')} [${category.label}]`
    ));
  }
  return found.length ? found : null;
};

const parse = (text) => {
  const all = parseAll(text);
  if (!all || all.length !== 1) return null;
  return all[0];
};

const pointsFor = (score) => {
  const hundredths = Math.round(Number(score) * 100);
  return POINT_HUNDREDTHS.get(hundredths) ?? GIVE_UP_POINTS;
};

const tally = (genres) => {
  const byId = new Map();
  for (const genre of genres || []) {
    const id = genre?.category;
    if (!IDS.has(id) || byId.has(id)) continue;
    byId.set(id, pointsFor(genre.score));
  }
  let points = 0;
  for (const category of CATEGORIES) {
    points += byId.has(category.id) ? byId.get(category.id) : MISSING_POINTS;
  }
  return { points, filed: byId.size };
};

const storedGenres = (row) => {
  let list = row?.genres;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) list = [];
  if (!list.length && IDS.has(row?.category)) {
    list = [{ category: row.category, score: row.score }];
  }
  return list;
};

const tallyRow = (row) => tally(storedGenres(row));

module.exports = {
  slug: 'songless',
  categories: CATEGORIES,
  ids: IDS,
  defaultCategory: DEFAULT_CATEGORY,
  podiumCategory: PODIUM,
  missingPoints: MISSING_POINTS,
  parse,
  parseAll,
  pointsFor,
  tally,
  tallyRow,
};
