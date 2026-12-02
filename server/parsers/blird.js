// Blird daily share. Guesses are the bird count. A fail has no birds.
// The share has no puzzle number, so it files on the upload day.

const WIN = /^I got today(?:'|’)s Blird Game in ((?:🐦)+)!$/u;
const FAIL = /^Today(?:'|’)s Blird Game was challenging!$/u;
const GUESS_CAP = 5;

const uploadDay = (now, timeZone) => {
  const date = now instanceof Date ? now : new Date(now || Date.now());
  const zone = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;
    if (!year || !month || !day) return date.toISOString().slice(0, 10);
    return `${year}-${month}-${day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const isLink = (line) => (
  /^<?https?:\/\//i.test(line)
  || /^<?(?:www\.)?app\.academy\.allaboutbirds\.org\b/i.test(line)
);

const parse = (text, options = {}) => {
  const lines = String(text || '').replace(/\r\n/g, '\n').trim().split('\n');
  const header = lines[0].trim();
  const win = header.match(WIN);
  const fail = !win && FAIL.test(header);
  if (!win && !fail) return null;

  let guesses = null;
  let solved = false;
  if (win) {
    guesses = [...win[1]].length;
    if (!Number.isInteger(guesses) || guesses < 1 || guesses > GUESS_CAP) return null;
    solved = true;
  }

  const snippet = lines
    .slice(1)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() && !isLink(line.trim()))
    .join('\n');
  const playedOn = uploadDay(options.now, options.timezone);
  const puzzleNumber = Number(playedOn.replace(/-/g, ''));
  if (!Number.isInteger(puzzleNumber)) return null;
  return {
    slug: 'blird',
    puzzle_number: puzzleNumber,
    played_on: playedOn,
    score: null,
    guesses,
    solved,
    snippet,
  };
};

module.exports = { slug: 'blird', parse };
