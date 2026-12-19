// Deep Sleeper daily share. Higher points win.
// #1 is 15 November 2026. The day resets at midnight Eastern.
// Unlimited runs are not filed. The challenge token carries the raw score.

const HEADER = /^My Deep Sleeper(?: College)? day\b/i;
const RUN = /^My Deep Sleeper(?: College)? run\b/i;
const POINTS = /:\s*([\d,]+)\s+points\b/i;
const TOKEN = /[?&]c=([A-Za-z0-9_-]+)/;
const SQUARES = /^[🟩🟨⬜🟥]+$/u;

const easternDay = (now) => {
  const date = now instanceof Date ? now : new Date(now || Date.now());
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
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

const daysBetween = (from, to) => {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 86400000);
};

const decodeToken = (token) => {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const pad = padded + '='.repeat((4 - (padded.length % 4)) % 4);
    const text = Buffer.from(pad, 'base64').toString('utf8');
    const parts = text.split('~');
    const score = Number(parts[1]);
    if (!Number.isInteger(score) || score < 0) return null;
    return score;
  } catch {
    return null;
  }
};

const scoreFromPaste = (source) => {
  const token = source.match(TOKEN);
  if (token) {
    const score = decodeToken(token[1]);
    if (score != null) return score;
  }
  const points = source.match(POINTS);
  if (!points) return null;
  const score = Number(points[1].replace(/,/g, ''));
  return Number.isInteger(score) && score >= 0 ? score : null;
};

const parse = (text, options = {}) => {
  const source = String(text || '').replace(/\r\n/g, '\n').trim();
  const lines = source.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  if (RUN.test(lines[0])) return null;
  if (!HEADER.test(lines[0])) return null;
  const score = scoreFromPaste(source);
  if (score == null) return null;
  const squares = lines.find((line) => SQUARES.test(line.replace(/\s/g, ''))) || '';
  const snippet = squares.replace(/\s/g, '');
  const playedOn = easternDay(options.now);
  const offset = daysBetween('2026-11-15', playedOn);
  if (offset == null || offset < 0) return null;
  return {
    slug: 'deep-sleeper',
    puzzle_number: offset + 1,
    played_on: playedOn,
    score,
    guesses: null,
    solved: true,
    snippet,
  };
};

module.exports = { slug: 'deep-sleeper', parse };
