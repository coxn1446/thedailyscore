// Flagle daily share. Six guesses. Fewer guesses win. X/6 is saved unsolved.
// #1 is 22 February 2022, so #1772 is 29 December 2026.
// Archive, challenge, and special-game pastes are not filed.

const HEADER = /^#Flagle\s+#(\d+)\s+\((\d{2})\.(\d{2})\.(\d{4})\)\s+([1-6Xx])\/6$/i;
const GUESS_CAP = 6;
const EPOCH = '2022-02-22';
const SQUARES = /[🟩🟥⬜⬛🟨]/u;

const daysBetween = (from, to) => {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 86400000);
};

const iso = (year, month, day) => (
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
);

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?(?:www\.)?flagle\.io\b/i.test(line);

const parse = (text) => {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim();
  if (/archive|challenge|special game/i.test(raw) || /flagle\.io\/archive/i.test(raw)) return null;
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  const header = lines[0].match(HEADER);
  if (!header) return null;
  const puzzleNumber = Number(header[1]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  const playedOn = iso(Number(header[4]), Number(header[3]), Number(header[2]));
  const check = new Date(`${playedOn}T00:00:00.000Z`);
  if (
    check.getUTCFullYear() !== Number(header[4])
    || check.getUTCMonth() + 1 !== Number(header[3])
    || check.getUTCDate() !== Number(header[2])
  ) {
    return null;
  }
  const offset = daysBetween(EPOCH, playedOn);
  if (offset == null || offset < 0 || offset + 1 !== puzzleNumber) return null;
  const token = header[5].toUpperCase();
  const solved = token !== 'X';
  const guesses = solved ? Number(token) : null;
  if (solved && (!Number.isInteger(guesses) || guesses < 1 || guesses > GUESS_CAP)) return null;
  const snippet = lines
    .slice(1)
    .filter((line) => !isLink(line))
    .join('\n');
  if (!snippet || !SQUARES.test(snippet)) return null;
  return {
    slug: 'flagle',
    puzzle_number: puzzleNumber,
    played_on: playedOn,
    score: null,
    guesses,
    solved,
    snippet,
  };
};

module.exports = { slug: 'flagle', parse };
