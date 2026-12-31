// Factoroid daily share. Points out of 1000. Higher wins.
// The share prints a weekday, month, and day. The puzzle number is that date as YYYYMMDD.
// A month and day still ahead of the reader uses the previous year.
// First listed day for all-time possible days is 16 December 2026.

const MONTHS = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ZONES = [
  { name: 'Troposphere', min: 0, max: 324, emoji: '☁️' },
  { name: 'Stratosphere', min: 325, max: 524, emoji: '🎈' },
  { name: 'Mesosphere', min: 525, max: 749, emoji: '🌠' },
  { name: 'Thermosphere', min: 750, max: 949, emoji: '🛰️' },
  { name: 'Exosphere', min: 950, max: 1000, emoji: '🌕' },
];

const HOST = /^(?:https?:\/\/)?(?:www\.)?factoroid\.io\/?$/i;
const DATE_LINE = /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})$/i;
const SCORE_LINE = /^(\d{1,4})\/1000$/;
const ZONE_LINE = /^I reached the (Troposphere|Stratosphere|Mesosphere|Thermosphere|Exosphere)!\s+(\S+)$/i;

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

const puzzleDay = (weekday, monthName, day, now, timeZone) => {
  const month = MONTHS[String(monthName || '').toLowerCase()];
  const date = Number(day);
  if (!month || !Number.isInteger(date) || date < 1 || date > 31) return null;
  const today = localParts(now, timeZone);
  if (!today) return null;
  let year = today.year;
  if (iso(year, month, date) > iso(today.year, today.month, today.day)) year -= 1;
  const played = iso(year, month, date);
  const check = new Date(`${played}T00:00:00.000Z`);
  if (check.getUTCMonth() + 1 !== month || check.getUTCDate() !== date) return null;
  const expected = WEEKDAYS[check.getUTCDay()];
  if (expected.toLowerCase() !== String(weekday || '').toLowerCase()) return null;
  return played;
};

const zoneFor = (score) => ZONES.find((zone) => score >= zone.min && score <= zone.max) || null;

const parse = (text, options = {}) => {
  const source = String(text || '').replace(/\r\n/g, '\n').trim();
  const lines = source.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length < 4) return null;
  if (!HOST.test(lines[0])) return null;
  const dateMatch = lines[1].match(DATE_LINE);
  if (!dateMatch) return null;
  const playedOn = puzzleDay(dateMatch[1], dateMatch[2], dateMatch[3], options.now, options.timezone);
  if (!playedOn) return null;
  const scoreMatch = lines[2].match(SCORE_LINE);
  if (!scoreMatch) return null;
  const score = Number(scoreMatch[1]);
  if (!Number.isInteger(score) || score < 0 || score > 1000) return null;
  const zoneMatch = lines[3].match(ZONE_LINE);
  if (!zoneMatch) return null;
  const zone = zoneFor(score);
  if (!zone) return null;
  if (zone.name.toLowerCase() !== zoneMatch[1].toLowerCase()) return null;
  if (zoneMatch[2] !== zone.emoji) return null;
  const puzzleNumber = Number(playedOn.replace(/-/g, ''));
  if (!Number.isInteger(puzzleNumber)) return null;
  return {
    slug: 'factoroid',
    puzzle_number: puzzleNumber,
    played_on: playedOn,
    score,
    guesses: null,
    solved: true,
    snippet: `${score}/1000\nI reached the ${zone.name}! ${zone.emoji}`,
  };
};

module.exports = { slug: 'factoroid', parse };
