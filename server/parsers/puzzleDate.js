// Puzzle numbers are the day the puzzle was posted, not the day it was pasted.
// Krillion #1 is 16 July 2026. Map Tap #0 is 21 June 2024.
// Wordle’s share number is days since 19 June 2021, so Wordle 1927 is 28 September 2026.
// Size It Up #1 is 10 August 2026, so #100 is 17 November 2026.
// Redactle #1 is 7 April 2022.
// Time Guesser #1 is 1 June 2023, so #1258 is 9 November 2026.
// Semantle #1 is 29 January 2022.
// Farflung #1 is 5 October 2026, so #44 is 17 November 2026.
// Eraly #1 is 16 October 2026, so #33 is 17 November 2026.
// Fermi #1 is 27 July 2026, so #115 is 18 November 2026.
// Hivemind #1 is 27 October 2026, so #24 is 19 November 2026.
// Noillirk daily #1 is 27 September 2026, so #54 is 19 November 2026.
// MedRare #1 is 28 October 2026, so #28 is 24 November 2026.
// Krillion (NYC) #1 is 2 December 2026, so #3 is 4 December 2026.
// Songless #1 is 29 August 2025, so #464 is 5 December 2026.
// Deep Sleeper #1 is 15 November 2026.
// Glyph #1 is 1 January 2026.
// Travle #1 is 15 December 2022, so #1470 is 23 December 2026.
// Factoroid uses the printed month and day. The puzzle number is that date as YYYYMMDD.
// First listed day for all-time possible days is 16 December 2026.
// Globle uses the printed date. The puzzle number is that date as YYYYMMDD.
// First listed day for all-time possible days is 26 January 2022.
// Flagle #1 is 22 February 2022, so #1772 is 29 December 2026.
// PaintSwirl #1 is 27 November 2026, so #33 is 29 December 2026.
// CineNerdle #1 is 3 November 2022, so #1520 is 31 December 2026.
// World Warp and Blird have no shared puzzle number and file on the upload day.
// Scorillion keeps the printed puzzle number and files on the upload day.

const addDays = (iso, days) => {
  const [year, month, day] = iso.split('-').map(Number);
  const stamp = Date.UTC(year, month - 1, day) + days * 86400000;
  const date = new Date(stamp);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const puzzleDate = (slug, puzzleNumber) => {
  const number = Number(puzzleNumber);
  if (!Number.isInteger(number)) return null;
  if (slug === 'krillion') return addDays('2026-07-16', number - 1);
  if (slug === 'map-tap') return addDays('2024-06-21', number);
  if (slug === 'wordle') return addDays('2021-06-19', number);
  if (slug === 'size-it-up') return addDays('2026-08-10', number - 1);
  if (slug === 'redactle') return addDays('2022-04-07', number - 1);
  if (slug === 'time-guesser') return addDays('2023-06-01', number - 1);
  if (slug === 'semantle') return addDays('2022-01-29', number - 1);
  if (slug === 'farflung') return addDays('2026-10-05', number - 1);
  if (slug === 'eraly') return addDays('2026-10-16', number - 1);
  if (slug === 'fermi') return addDays('2026-07-27', number - 1);
  if (slug === 'hivemind') return addDays('2026-10-27', number - 1);
  if (slug === 'noillirk') return addDays('2026-09-27', number - 1);
  if (slug === 'medrare') return addDays('2026-10-28', number - 1);
  if (slug === 'krillion-nyc') return addDays('2026-12-02', number - 1);
  if (slug === 'songless') return addDays('2025-08-29', number - 1);
  if (slug === 'deep-sleeper') return addDays('2026-11-15', number - 1);
  if (slug === 'glyph') return addDays('2026-01-01', number - 1);
  if (slug === 'travle') return addDays('2022-12-15', number - 1);
  if (slug === 'flagle') return addDays('2022-02-22', number - 1);
  if (slug === 'paint-swirl') return addDays('2026-11-27', number - 1);
  if (slug === 'cinenerdle') return addDays('2022-11-03', number - 1);
  if (slug === 'globle' || slug === 'factoroid') {
    const text = String(number);
    if (!/^\d{8}$/.test(text)) return null;
    const year = Number(text.slice(0, 4));
    const month = Number(text.slice(4, 6));
    const day = Number(text.slice(6, 8));
    const played = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const check = new Date(`${played}T00:00:00.000Z`);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) {
      return null;
    }
    return played;
  }
  return null;
};

module.exports = { puzzleDate };
