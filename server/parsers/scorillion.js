// Scorillion daily share. Higher points win.
// The share prints a puzzle number. There is no known first day, so it files on the upload day.

const HEADER = /^SCORILLION\s+#(\d+)\s+🏟️\s+(\S+)\s+([\d,]+)\s*pts\b/iu;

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

const parse = (text, options = {}) => {
  const source = String(text || '').replace(/\r\n/g, '\n').trim();
  const header = source.match(HEADER);
  if (!header) return null;
  const puzzleNumber = Number(header[1]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  const snippet = header[2].trim();
  const score = Number(header[3].replace(/,/g, ''));
  if (!snippet || !Number.isInteger(score) || score < 0) return null;
  const playedOn = uploadDay(options.now, options.timezone);
  return {
    slug: 'scorillion',
    puzzle_number: puzzleNumber,
    played_on: playedOn,
    score,
    guesses: null,
    solved: true,
    snippet,
  };
};

module.exports = { slug: 'scorillion', parse };
