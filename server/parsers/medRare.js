// MedRare daily share. Depth points across seven patients. Higher wins.
// #1 is 28 October 2026, so #28 is 24 November 2026.

const HEADER = /^MedRare\s+#(\d+)\s*·\s*([\d,]+)\s*$/u;

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?(?:www\.)?medrare\.(?:io|net|xyz)\b/i.test(line);
const isPercent = (line) => /^Top\s*~?\d+%/i.test(line);

const parse = (text) => {
  const lines = String(text || '').replace(/\r\n/g, '\n').trim().split('\n');
  const header = lines[0].trim().match(HEADER);
  if (!header) return null;
  const puzzleNumber = Number(header[1]);
  const score = Number(header[2].replace(/,/g, ''));
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  if (!Number.isInteger(score) || score < 0 || score > 1500) return null;
  const snippet = lines
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line && !isLink(line) && !isPercent(line))
    .join('\n');
  return {
    slug: 'medrare',
    puzzle_number: puzzleNumber,
    score,
    guesses: null,
    solved: true,
    snippet,
  };
};

module.exports = { slug: 'medrare', parse };
