// Globle daily share. Printed date, heat squares, and guess count. Fewer guesses win.
// Uncapped. First listed day for all-time possible days is 26 January 2022.
// The share sheet may put "Globle Stats" above the date. The heat trail wraps every eight squares.
// Practice, Unlimited, and archive pastes are not filed. A share with no green square is unfinished.

const MONTHS = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const HEADER = /^🌎\s+([A-Za-z]{3})\.?\s+(\d{1,2}),\s+(\d{4})\s+🌍$/u;
const TITLE = /^globle stats$/i;
const GUESSES = /=\s*(\d+)\s*$/;
const SQUARES = /[⬜🟨🟧🟥🟩⬛🟦]/u;
const GREEN = /🟩/u;

const iso = (year, month, day) => (
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
);

const playedOn = (monthName, day, year) => {
  const month = MONTHS[String(monthName || '').slice(0, 3).toLowerCase()];
  const date = Number(day);
  const y = Number(year);
  if (!month || !Number.isInteger(date) || date < 1 || date > 31) return null;
  if (!Number.isInteger(y) || y < 2022) return null;
  const played = iso(y, month, date);
  const check = new Date(`${played}T00:00:00.000Z`);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== date) {
    return null;
  }
  return played;
};

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?(?:www\.)?globle-game\.com\b/i.test(line);

const parse = (text) => {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim();
  if (/practice|unlimited|archive/i.test(raw) || /globle-game\.com\/practice/i.test(raw)) return null;
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  const headerIndex = lines.findIndex((line) => HEADER.test(line));
  if (headerIndex < 0) return null;
  if (lines.slice(0, headerIndex).some((line) => !TITLE.test(line))) return null;
  const header = lines[headerIndex].match(HEADER);
  if (!header) return null;
  const played = playedOn(header[1], header[2], header[3]);
  if (!played) return null;
  const body = lines.slice(headerIndex + 1);
  const guessLine = body.find((line) => GUESSES.test(line));
  if (!guessLine) return null;
  const guesses = Number(guessLine.match(GUESSES)[1]);
  if (!Number.isInteger(guesses) || guesses < 1) return null;
  if (!body.some((line) => GREEN.test(line))) return null;
  const snippet = body
    .filter((line) => !isLink(line) && line !== '#globle')
    .join('\n');
  if (!snippet || !SQUARES.test(snippet)) return null;
  const puzzleNumber = Number(played.replace(/-/g, ''));
  return {
    slug: 'globle',
    puzzle_number: puzzleNumber,
    played_on: played,
    score: null,
    guesses,
    solved: true,
    snippet,
  };
};

module.exports = { slug: 'globle', parse };
