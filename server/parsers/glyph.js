// Glyph daily share. Four decode attempts. Fewer guesses win.
// The printed UTC date is the puzzle day. Glyph #1 is 1 January 2026.
// Challenge shares are not filed.

const HEADER = /^Glyph (\d{4}-\d{2}-\d{2}) \| (X|[1-4])\/4(?: ✨)?$/u;
const GUESS_CAP = 4;
const EPOCH = '2026-01-01';

const daysBetween = (from, to) => {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 86400000);
};

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?(?:www\.)?glyph\.today\b/i.test(line);

const parse = (text) => {
  const source = String(text || '').replace(/\r\n/g, '\n').trim();
  if (/^Glyph Challenge\b/i.test(source)) return null;
  const lines = source.split('\n');
  const header = lines[0].trim().match(HEADER);
  if (!header) return null;
  const playedOn = header[1];
  const offset = daysBetween(EPOCH, playedOn);
  if (offset == null || offset < 0) return null;
  const puzzleNumber = offset + 1;
  const solved = header[2] !== 'X';
  const guesses = solved ? Number(header[2]) : null;
  if (solved && (!Number.isInteger(guesses) || guesses < 1 || guesses > GUESS_CAP)) return null;
  const snippet = lines
    .slice(1)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() && !isLink(line.trim()))
    .join('\n');
  return {
    slug: 'glyph',
    puzzle_number: puzzleNumber,
    played_on: playedOn,
    score: null,
    guesses,
    solved,
    snippet,
  };
};

module.exports = { slug: 'glyph', parse };
