// World Warp daily share. Maps correct out of five. Higher wins.
// The share has no puzzle number, so it files on the upload day.

const HEADER = /^I got (\d+)\s*\/\s*5 maps in today(?:'|’)s World Warp!\s*$/iu;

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

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?(?:www\.)?geographido\.com\b/i.test(line);

const parse = (text, options = {}) => {
  const lines = String(text || '').replace(/\r\n/g, '\n').trim().split('\n');
  const header = lines[0].trim().match(HEADER);
  if (!header) return null;
  const score = Number(header[1]);
  if (!Number.isInteger(score) || score < 0 || score > 5) return null;
  const snippet = lines
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line && !isLink(line))
    .join('\n');
  const playedOn = uploadDay(options.now, options.timezone);
  const puzzleNumber = Number(playedOn.replace(/-/g, ''));
  if (!Number.isInteger(puzzleNumber)) return null;
  return {
    slug: 'world-warp',
    puzzle_number: puzzleNumber,
    played_on: playedOn,
    score,
    guesses: null,
    solved: true,
    snippet,
  };
};

module.exports = { slug: 'world-warp', parse };
