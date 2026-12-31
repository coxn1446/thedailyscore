// Travle daily share. Extra guesses over the shortest route. Lower wins.
// #1 is 15 December 2022, so #1470 is 23 December 2026.
// Challenge, weekly, and other maps are not filed.
// A miss share is "(N away)" with no extra-guess total, and it files unsolved.

const SOLVED = /^#travle\s+#(\d+)\s+\+(\d+)(.*)$/i;
const MISS = /^#travle\s+#(\d+)\s+\((\d+)\s+away\)(.*)$/i;
const SQUARES = /[✅🟩🟧🟥⬜⬛🟨🟢🟠🔴]/u;

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?(?:www\.)?travle\.earth\b/i.test(line);

const squaresOf = (text) => {
  const marks = String(text || '').match(/[✅🟩🟧🟥⬜⬛🟨🟢🟠🔴]/gu);
  return marks ? marks.join('') : '';
};

const snippetOf = (lines, extra) => {
  const fromHeader = squaresOf(extra);
  const fromBody = lines.slice(1).filter((line) => !isLink(line)).map(squaresOf).filter(Boolean);
  return fromBody.join('\n') || fromHeader;
};

const parse = (text) => {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim();
  if (/^#travle_/i.test(raw) || /travle\.earth\/challenge/i.test(raw)) return null;
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  const missed = lines[0].match(MISS);
  if (missed) {
    const puzzleNumber = Number(missed[1]);
    if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
    const snippet = snippetOf(lines, missed[3]);
    if (!snippet || !SQUARES.test(snippet)) return null;
    return {
      slug: 'travle',
      puzzle_number: puzzleNumber,
      score: null,
      guesses: null,
      solved: false,
      snippet,
    };
  }
  const header = lines[0].match(SOLVED);
  if (!header) return null;
  if (/\(\d+\s+away\)/i.test(header[3] || '')) return null;
  const puzzleNumber = Number(header[1]);
  const score = Number(header[2]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  if (!Number.isInteger(score) || score < 0) return null;
  const snippet = snippetOf(lines, header[3]);
  if (!snippet || !SQUARES.test(snippet)) return null;
  return {
    slug: 'travle',
    puzzle_number: puzzleNumber,
    score,
    guesses: null,
    solved: true,
    snippet,
  };
};

module.exports = { slug: 'travle', parse };
