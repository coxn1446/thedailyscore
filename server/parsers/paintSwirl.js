// PaintSwirl daily share. Total out of 300. Higher wins.
// Puzzle #1 is 27 November 2026, so #33 is 29 December 2026.
// Practice and unfinished days are not filed.

const HEADER = /^PaintSwirl\s+#(\d+)\s+[—–-]\s+(\d+)\s*\/\s*300(?:\s*·\s*Top\s+\d+%)?$/i;
const ROUND = /(?:🔥|🟩|🟨|🟧|🟥|💀)\s+(\d{1,3})/gu;
const EPOCH_SLUG = 'paint-swirl';

const parse = (text) => {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim();
  if (/practice/i.test(raw)) return null;
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  const header = lines[0].match(HEADER);
  if (!header) return null;
  const puzzleNumber = Number(header[1]);
  const score = Number(header[2]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  if (!Number.isInteger(score) || score < 3 || score > 300) return null;
  const rounds = [];
  for (const line of lines.slice(1)) {
    if (/^<?https?:\/\//i.test(line) || /^<?(?:www\.)?paintswirl\.com\b/i.test(line)) continue;
    for (const match of line.matchAll(ROUND)) {
      const value = Number(match[1]);
      if (!Number.isInteger(value) || value < 1 || value > 100) return null;
      rounds.push(value);
    }
  }
  if (rounds.length !== 3) return null;
  if (rounds.reduce((sum, value) => sum + value, 0) !== score) return null;
  const snippet = lines
    .slice(1)
    .filter((line) => !/^<?https?:\/\//i.test(line) && !/^<?(?:www\.)?paintswirl\.com\b/i.test(line))
    .join('\n');
  return {
    slug: EPOCH_SLUG,
    puzzle_number: puzzleNumber,
    score,
    guesses: null,
    solved: true,
    snippet,
  };
};

module.exports = { slug: EPOCH_SLUG, parse };
