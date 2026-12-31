// Closest To The Pin daily share. Total out of 300. Higher wins.
// The share prints a month and day. The puzzle number is that date as YYYYMMDD.
// A month and day still ahead of the reader uses the previous year.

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

const HEADER = /Closest To The Pin\s*[·•.\-—–]\s*([A-Za-z]+)\s+(\d{1,2})/i;
const TOTAL = /Total:\s*([\d,]+)\s*\/\s*([\d,]+)/i;

const localParts = (now, timeZone) => {
  const date = now instanceof Date ? now : new Date(now || Date.now());
  const zone = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = Number(parts.find((part) => part.type === 'year')?.value);
    const month = Number(parts.find((part) => part.type === 'month')?.value);
    const day = Number(parts.find((part) => part.type === 'day')?.value);
    if (!year || !month || !day) return null;
    return { year, month, day };
  } catch {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
  }
};

const iso = (year, month, day) => (
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
);

const puzzleDay = (monthName, day, now, timeZone) => {
  const month = MONTHS[String(monthName || '').slice(0, 3).toLowerCase()];
  const date = Number(day);
  if (!month || !Number.isInteger(date) || date < 1 || date > 31) return null;
  const today = localParts(now, timeZone);
  if (!today) return null;
  let year = today.year;
  if (iso(year, month, date) > iso(today.year, today.month, today.day)) year -= 1;
  const played = iso(year, month, date);
  const check = new Date(`${played}T00:00:00.000Z`);
  if (check.getUTCMonth() + 1 !== month || check.getUTCDate() !== date) return null;
  return played;
};

const leagueLine = (text, emoji, label) => {
  const match = text.match(new RegExp(`(?:${emoji}\\s*)?${label}:\\s*(\\d+)`, 'i'));
  if (!match) return null;
  const score = Number(match[1]);
  if (!Number.isInteger(score) || score < 0 || score > 300) return null;
  return `${emoji} ${label}: ${score}`;
};

const parse = (text, options = {}) => {
  const source = String(text || '').replace(/\r\n/g, '\n').trim();
  const header = source.match(HEADER);
  if (!header) return null;
  const playedOn = puzzleDay(header[1], header[2], options.now, options.timezone);
  if (!playedOn) return null;
  const total = source.match(TOTAL);
  if (!total) return null;
  const score = Number(total[1].replace(/,/g, ''));
  const maximum = Number(total[2].replace(/,/g, ''));
  if (!Number.isInteger(score) || score < 0 || score > 300) return null;
  if (maximum !== 300) return null;
  const nfl = leagueLine(source, '🏈', 'NFL');
  const nhl = leagueLine(source, '🏒', 'NHL');
  const nba = leagueLine(source, '🏀', 'NBA');
  const mlb = leagueLine(source, '⚾', 'MLB');
  if (nfl && nhl) return null;
  const first = nfl || nhl;
  if (!first || !nba || !mlb) return null;
  const puzzleNumber = Number(playedOn.replace(/-/g, ''));
  if (!Number.isInteger(puzzleNumber)) return null;
  return {
    slug: 'closest-to-the-pin',
    puzzle_number: puzzleNumber,
    played_on: playedOn,
    score,
    guesses: null,
    solved: true,
    snippet: [first, nba, mlb].join('\n'),
  };
};

module.exports = { slug: 'closest-to-the-pin', parse };
