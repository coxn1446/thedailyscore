// Noillirk Daily Climb share. Higher wins.
// Live share: "Noillirk 🎈 The Daily Climb · No. 97 · 1,173m"
// Daily No. 1 is 27 September 2026. Classic and Endless are not filed.
// Leftover clone pastes still use "Noillirk daily #N - Xm".

const CLIMB_HEADER = /^Noillirk(?: 🎈)? The Daily Climb · No\. (\d+) · ([\d,]+(?:\.\d+)?)(m| km)$/u;
const OLD_HEADER = /^Noillirk(?: (endless|daily)(?: #(\d+))?)? - ([\d,]+(?:\.\d+)?)(m| km)$/u;
const EDITION = /^(?:Site edition [0-9a-f]{4,}|Recovered-board matching \(legacy\)) · /i;
const EPOCH = '2026-09-27';

const isLink = (line) => /^<?https?:\/\//i.test(line)
  || /^<?(?:www\.)?(?:noillirkgame\.com|playdaily\.org|crowdict\.com|noillirk\.com)\b/i.test(line)
  || /playdaily\.org\/noillirk/i.test(line)
  || /^Climb today's prompts:/i.test(line);

const addDays = (iso, days) => {
  const [year, month, day] = iso.split('-').map(Number);
  const stamp = Date.UTC(year, month - 1, day) + days * 86400000;
  const date = new Date(stamp);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const metersOf = (raw, unit) => {
  const value = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(value) || value < 0) return null;
  const meters = Math.round(unit === ' km' ? value * 1000 : value);
  if (!Number.isInteger(meters) || meters > 1000000) return null;
  return meters;
};

const snippetOf = (lines) => lines
  .slice(1)
  .map((line) => line.trim())
  .filter((line) => line && !isLink(line) && !EDITION.test(line))
  .join('\n');

const filed = (puzzleNumber, score, lines) => ({
  slug: 'noillirk',
  puzzle_number: puzzleNumber,
  played_on: addDays(EPOCH, puzzleNumber - 1),
  score,
  guesses: null,
  solved: true,
  snippet: snippetOf(lines),
});

const parseClimb = (lines) => {
  const header = lines[0].trim().match(CLIMB_HEADER);
  if (!header) return null;
  const score = metersOf(header[2], header[3]);
  if (score == null) return null;
  const puzzleNumber = Number(header[1]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  return filed(puzzleNumber, score, lines);
};

const parseOld = (lines) => {
  const header = lines[0].trim().match(OLD_HEADER);
  if (!header || header[1] !== 'daily' || !header[2]) return null;
  const score = metersOf(header[3], header[4]);
  if (score == null) return null;
  const puzzleNumber = Number(header[2]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  return filed(puzzleNumber, score, lines);
};

const parse = (text) => {
  const lines = String(text || '').replace(/\r\n/g, '\n').trim().split('\n');
  if (!lines[0]) return null;
  return parseClimb(lines) || parseOld(lines);
};

module.exports = { slug: 'noillirk', parse };
