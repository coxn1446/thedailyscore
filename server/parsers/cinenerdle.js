// CineNerdle Original daily share. Swaps used are the score. Lower wins.
// Puzzle #1 is 3 November 2022, so #1520 is 31 December 2026.
// A loss still prints the grid, with white tiles left. Losses, Reversal,
// community puzzles, and the other modes are not filed.

const HEADER = /^CineNerdle\s+#(\d+)\s*$/i;
const GRID = /^[🟪🟦🟥🟧🟩🟨⬜]{4}$/u;
const SWAPS = /^Swaps Left:\s*(\d+)\s*$/i;
const SOLVED = /^[🟪🟦🟥🟧🟩🟨]{4}$/u;
const SWAP_CAP = 15;

const isLink = (line) => /^<?https?:\/\//i.test(line) || /^<?(?:www\.)?cinenerdle\.app\b/i.test(line);

const parse = (text) => {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim();
  if (/cinenerdle\.app\/puzzles\//i.test(raw)) return null;
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  const header = lines[0].match(HEADER);
  if (!header) return null;
  const puzzleNumber = Number(header[1]);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) return null;
  const body = lines.slice(1).filter((line) => !isLink(line));
  if (body.length < 5) return null;
  const grid = body.slice(0, 4);
  if (!grid.every((line) => GRID.test(line))) return null;
  if (!grid.every((line) => SOLVED.test(line))) return null;
  const swapsLine = body[4];
  const swaps = swapsLine.match(SWAPS);
  if (!swaps) return null;
  if (body.slice(5).length) return null;
  const left = Number(swaps[1]);
  if (!Number.isInteger(left) || left < 0 || left > SWAP_CAP) return null;
  return {
    slug: 'cinenerdle',
    puzzle_number: puzzleNumber,
    score: SWAP_CAP - left,
    guesses: null,
    solved: true,
    snippet: grid.join('\n'),
  };
};

module.exports = { slug: 'cinenerdle', parse };
