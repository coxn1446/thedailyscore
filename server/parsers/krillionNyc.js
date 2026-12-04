// Newyorkcillion / Krillion (NYC) daily share.
// "Newyorkcillion #3" then "275 pts · top 34% · niche 57/100", then the tray.
// Higher points win. #1 is 2 December 2026.

const HEADER = /^Newyorkcillion\s+#(\d+)\s*$/iu;
const SCORE = /^([\d,]+)\s*pts(?:\s*[·•.]\s*(.+))?$/iu;

const isLink = (line) => /^<?https?:\/\//i.test(line);

const parse = (text) => {
  const lines = String(text || '').replace(/\r\n/g, '\n').trim().split('\n');
  const header = lines[0].trim().match(HEADER);
  if (!header) return null;
  const puzzleNumber = Number(header[1]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  const trimmed = lines.slice(1).map((line) => line.trim());
  const scoreLine = trimmed.find((line) => SCORE.test(line));
  if (!scoreLine) return null;
  const matched = scoreLine.match(SCORE);
  const score = Number(matched[1].replace(/,/g, ''));
  if (!Number.isInteger(score) || score < 0) return null;
  const meta = matched[2] ? matched[2].trim() : '';
  const cells = trimmed.filter((line) => line && !isLink(line) && line !== scoreLine);
  const snippet = [...(meta ? [meta] : []), ...cells].filter(Boolean).join('\n');
  return {
    slug: 'krillion-nyc',
    puzzle_number: puzzleNumber,
    score,
    guesses: null,
    solved: true,
    snippet,
  };
};

module.exports = { slug: 'krillion-nyc', parse };
