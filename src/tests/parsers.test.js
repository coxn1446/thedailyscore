const { parsePaste, parsers } = require('../../server/parsers');
const { puzzleDate } = require('../../server/parsers/puzzleDate');
const { fixtures, now } = require('../../server/parsers/fixtures');

describe('score parsers', () => {
  test('registers one parser per catalog slug', () => {
    expect(parsers).toBeInstanceOf(Map);
    expect([...parsers.keys()]).toEqual([
      'map-tap',
      'krillion',
      'size-it-up',
      'wordle',
      'redactle',
      'time-guesser',
      'semantle',
      'farflung',
      'eraly',
      'fermi',
      'noillirk',
      'world-warp',
      'medrare',
      'blird',
      'krillion-nyc',
      'songless',
      'closest-to-the-pin',
      'scorillion',
      'deep-sleeper',
      'glyph',
      'travle',
      'globle',
      'flagle',
      'paint-swirl',
      'cinenerdle',
    ]);
  });

  test.each(fixtures)('reads $slug puzzle $puzzle_number', (fixture) => {
    const parsed = parsePaste(fixture.paste, { now: fixture.now });
    expect(parsed).toMatchObject({
      slug: fixture.slug,
      puzzle_number: fixture.puzzle_number,
      score: fixture.score,
      guesses: fixture.guesses,
      solved: fixture.solved,
    });
    expect(parsed.snippet.length).toBeGreaterThan(0);
    if (fixture.slug === 'wordle') expect(parsed.score).toBeNull();
  });

  test('reads a one-line Map Tap share and an unsolved Wordle', () => {
    const map = parsePaste(
      'https://maptap.gg September 5 91🎯 98🔥 96🎯 77🎉 96🏅 Final score: 900 Antipode!',
      { now }
    );
    expect(map).toMatchObject({ slug: 'map-tap', puzzle_number: 806, score: 900, guesses: null });

    const missed = parsePaste('Wordle 50 X/6\n\n⬛⬛⬛⬛⬛', { now });
    expect(missed).toMatchObject({
      slug: 'wordle',
      puzzle_number: 50,
      score: null,
      guesses: null,
      solved: false,
    });
  });

  test('reads a Size It Up paste that has no puzzle number', () => {
    const paste = [
      'Size It Up',
      'Overall Score 282',
      '',
      '🟥🟥⬜⬜⬜ 48',
      '🟥⬜⬜⬜⬜ 11',
      '🟥🟥🟥🟥🟥 98',
      '🟥🟥🟥🟥⬜ 51',
      '🟥🟥🟥🟥⬜ 74',
      'https://magnitudle.com/size-it-up',
    ].join('\n');
    const evening = new Date('2026-09-28T02:30:00.000Z');
    const parsed = parsePaste(paste, { now: evening, timezone: 'America/New_York' });
    expect(parsed).toMatchObject({
      slug: 'size-it-up',
      puzzle_number: 20260927,
      played_on: '2026-09-27',
      score: 282,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toContain('98');
    expect(parsed.snippet).not.toContain('magnitudle');
    expect(parsed.snippet).not.toContain('Overall Score');

    const utc = parsePaste(paste, { now: evening, timezone: 'UTC' });
    expect(utc.puzzle_number).toBe(20260928);
    expect(utc.played_on).toBe('2026-09-28');
  });

  test('reads the Magnitudle Size It Up card', () => {
    const paste = [
      'Magnitudle — Size It Up',
      '2026-11-03',
      '',
      'Score: 212/500',
      '',
      '🟥🟥🟥⬜⬜ 64',
      '🟥⬜⬜⬜⬜ 16',
      '🟥🟥⬜⬜⬜ 33',
      '🟥🟥🟥⬜⬜ 58',
      '🟥🟥⬜⬜⬜ 41',
      '',
      'https://magnitudle.com/size-it-up ',
    ].join('\n');
    const parsed = parsePaste(paste, { now, timezone: 'America/New_York' });
    expect(parsed).toMatchObject({
      slug: 'size-it-up',
      puzzle_number: 20261103,
      played_on: '2026-11-03',
      score: 212,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe([
      '🟥🟥🟥⬜⬜ 64',
      '🟥⬜⬜⬜⬜ 16',
      '🟥🟥⬜⬜⬜ 33',
      '🟥🟥🟥⬜⬜ 58',
      '🟥🟥⬜⬜⬜ 41',
    ].join('\n'));
    expect(parsePaste('Magnitudle — Size It Up\n2026-13-40\nScore: 10/500', { now })).toBeNull();
  });

  test('reads a Size It Up card that prints the puzzle number on its own line', () => {
    const paste = [
      'Size It Up',
      '#100',
      '',
      'Score: 96/500',
      '',
      '🟥🟥⬜⬜⬜ 49',
      '⬜⬜⬜⬜⬜ 4',
      '🟥⬜⬜⬜⬜ 14',
      '🟥⬜⬜⬜⬜ 29',
      '⬜⬜⬜⬜⬜ 0',
      '',
      'https://magnitudle.com/size-it-up',
    ].join('\n');
    const parsed = parsePaste(paste, { now, timezone: 'America/New_York' });
    expect(parsed).toMatchObject({
      slug: 'size-it-up',
      puzzle_number: 100,
      score: 96,
      guesses: null,
      solved: true,
    });
    expect(parsed.played_on).toBeUndefined();
    expect(puzzleDate('size-it-up', 1)).toBe('2026-08-10');
    expect(puzzleDate('size-it-up', 100)).toBe('2026-11-17');
    expect(parsed.snippet).toBe([
      '🟥🟥⬜⬜⬜ 49',
      '⬜⬜⬜⬜⬜ 4',
      '🟥⬜⬜⬜⬜ 14',
      '🟥⬜⬜⬜⬜ 29',
      '⬜⬜⬜⬜⬜ 0',
    ].join('\n'));
    expect(parsePaste('Size It Up\n#100\nOverall Score 10', { now })).toMatchObject({
      puzzle_number: 20260927,
      score: 10,
    });
    expect(parsePaste('Size It Up\nScore: 96/500', { now })).toBeNull();
  });

  test('reads a Size It Up card that prints the puzzle number on the title line', () => {
    const paste = [
      'Size It Up #137',
      '',
      'Score: 216/500',
      '',
      '🟥🟥🟥🟥⬜ 83',
      '🟥🟥⬜⬜⬜ 32',
      '🟥⬜⬜⬜⬜ 13',
      '🟥⬜⬜⬜⬜ 18',
      '🟥🟥🟥🟥⬜ 70',
      '',
      'https://magnitudle.com/size-it-up',
    ].join('\n');
    const parsed = parsePaste(paste, { now, timezone: 'America/New_York' });
    expect(parsed).toMatchObject({
      slug: 'size-it-up',
      puzzle_number: 137,
      score: 216,
      guesses: null,
      solved: true,
    });
    expect(puzzleDate('size-it-up', 137)).toBe('2026-12-24');
    expect(parsed.snippet).toBe([
      '🟥🟥🟥🟥⬜ 83',
      '🟥🟥⬜⬜⬜ 32',
      '🟥⬜⬜⬜⬜ 13',
      '🟥⬜⬜⬜⬜ 18',
      '🟥🟥🟥🟥⬜ 70',
    ].join('\n'));
  });

  test('maps a Wordle share number onto the NYT print date', () => {
    expect(puzzleDate('wordle', 1927)).toBe('2026-09-28');
    expect(puzzleDate('wordle', 0)).toBe('2021-06-19');
  });

  test('reads a solved Redactle and a give-up', () => {
    const solved = parsePaste(
      ['I cracked Redactle #1671 in 35 guesses!', '🎲 35 | 🔥 3 | Avg 28.15 | Hints: none | ⏱️ 5m19s'].join('\n'),
      { now }
    );
    expect(solved).toMatchObject({
      slug: 'redactle',
      puzzle_number: 1671,
      score: null,
      guesses: 35,
      solved: true,
      duration_seconds: 319,
      hints: 0,
    });
    expect(puzzleDate('redactle', 1)).toBe('2022-04-07');
    expect(puzzleDate('redactle', 1671)).toBe('2026-11-02');

    const gaveUp = parsePaste(
      ['I gave up on Redactle #1665 after 76 guesses.', '🎲 76 | 🔥 9 | Avg 38.38 | Hints👆3, 💬1 | ⏱️ 16m16s'].join('\n'),
      { now }
    );
    expect(gaveUp).toMatchObject({
      slug: 'redactle',
      puzzle_number: 1665,
      guesses: 76,
      solved: false,
      duration_seconds: 976,
      hints: 4,
    });
    expect(parsePaste('I cracked Redactle #10 in 4 guesses!\n🎲 9 | 🔥 1 | Avg 10 | Hints: none | ⏱️ 1m', { now })).toBeNull();

    const oneGuess = parsePaste(
      ['I cracked Redactle #1729 in 1 guess!', '🎯 Snipe', '🎲 1 | 🔥 2 | Avg 38.00 | Hints: none | ⏱️ 2m10'].join('\n'),
      { now }
    );
    expect(oneGuess).toMatchObject({
      slug: 'redactle',
      puzzle_number: 1729,
      guesses: 1,
      solved: true,
      duration_seconds: 130,
      hints: 0,
    });
  });

  test('reads a Time Guesser share and drops the site link', () => {
    const paste = [
      'TimeGuessr #1258 — 21,347/50,000',
      '',
      '1️⃣ 🏆3,975 · 📅 20y · 🌍 761.4mi',
      '2️⃣ 🏆2,747 · 📅 19y · 🌍 1542.2mi',
      '3️⃣ 🏆5,572 · 📅 0y · 🌍 2350.9mi',
      '4️⃣ 🏆5,008 · 📅 0y · 🌍 5548.7mi',
      '5️⃣ 🏆4,045 · 📅 15y · 🌍 1040.6mi',
      '',
      'https://timeguessr.com',
    ].join('\n');
    const parsed = parsePaste(paste, { now });
    expect(parsed).toMatchObject({
      slug: 'time-guesser',
      puzzle_number: 1258,
      score: 21347,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe([
      '1️⃣ 🏆3,975 · 📅 20y · 🌍 761.4mi',
      '2️⃣ 🏆2,747 · 📅 19y · 🌍 1542.2mi',
      '3️⃣ 🏆5,572 · 📅 0y · 🌍 2350.9mi',
      '4️⃣ 🏆5,008 · 📅 0y · 🌍 5548.7mi',
      '5️⃣ 🏆4,045 · 📅 15y · 🌍 1040.6mi',
    ].join('\n'));
    expect(parsed.snippet).not.toContain('timeguessr.com');
    expect(puzzleDate('time-guesser', 1)).toBe('2023-06-01');
    expect(puzzleDate('time-guesser', 1258)).toBe('2026-11-09');
    expect(parsePaste('TimeGuessr #1258 - 21,347/50,000', { now })).toMatchObject({ score: 21347 });
    expect(parsePaste('TimeGuessr #1258 — 60,000/50,000', { now })).toBeNull();
    expect(parsePaste('TimeGuessr #1258 — 100/1000', { now })).toBeNull();
  });

  test('reads a Farflung share and drops the result link', () => {
    const parsed = parsePaste(
      ['Farflung #44 · 125/500 km', 'Uncommon · Miss · Miss · Rare · Miss', 'https://farflung.game/s/kvb4h2?e=44'].join('\n'),
      { now }
    );
    expect(parsed).toMatchObject({
      slug: 'farflung',
      puzzle_number: 44,
      score: 125,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe('Uncommon · Miss · Miss · Rare · Miss');
    expect(parsed.snippet).not.toContain('farflung.game');
    expect(puzzleDate('farflung', 1)).toBe('2026-10-05');
    expect(puzzleDate('farflung', 44)).toBe('2026-11-17');
    expect(parsePaste('Farflung #44 · 501/500 km', { now })).toBeNull();
    expect(parsePaste('Farflung #44 · 125/1000 km', { now })).toBeNull();
  });

  test('reads an Eraly share and keeps the bar and squares', () => {
    const parsed = parsePaste(
      ['Eraly #33 · I travelled to 1903 AD', '▰▰▰▰▰▰▰▱▱▱ 470/700', '🟨🟩🟧🟩🟨🟩🟩', 'https://eraly.io'].join('\n'),
      { now }
    );
    expect(parsed).toMatchObject({
      slug: 'eraly',
      puzzle_number: 33,
      score: 470,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe(['▰▰▰▰▰▰▰▱▱▱ 470/700', '🟨🟩🟧🟩🟨🟩🟩'].join('\n'));
    expect(parsed.snippet).not.toContain('eraly.io');
    expect(puzzleDate('eraly', 1)).toBe('2026-10-16');
    expect(puzzleDate('eraly', 33)).toBe('2026-11-17');
    expect(parsePaste('Eraly #33 · I travelled to 1903 AD', { now })).toBeNull();
    expect(parsePaste('Eraly #33 · I travelled to 1903 AD\n800/700', { now })).toBeNull();
    expect(parsePaste('Eraly #33 · I travelled to 1903 AD\n470/500', { now })).toBeNull();
  });

  test('reads a Fermi share and keeps the printed multiple', () => {
    const paste = [
      'Fermi · No. 115',
      '01 ↓ 2.80×',
      '02 ↓ 7.53×',
      '03 ↑ 16,667×',
      '─────────',
      '27.6× score · top 75%',
      '<https://fermi.gg/s/daily>',
    ].join('\n');
    const parsed = parsePaste(paste, { now });
    expect(parsed).toMatchObject({
      slug: 'fermi',
      puzzle_number: 115,
      score: 27.6,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toContain('16,667×');
    expect(parsed.snippet).not.toContain('fermi.gg');
    expect(parsed.snippet).not.toContain('27.6×');
    expect(puzzleDate('fermi', 1)).toBe('2026-07-27');
    expect(puzzleDate('fermi', 115)).toBe('2026-11-18');
    expect(puzzleDate('fermi', 116)).toBe('2026-11-19');

    const tight = parsePaste('Fermi · No. 5\n1.94× score\nfermi.gg', { now });
    expect(tight).toMatchObject({ slug: 'fermi', puzzle_number: 5, score: 1.94 });
    const capped = parsePaste('Fermi · No. 8\n1,000× score · top 1%', { now });
    expect(capped.score).toBe(1000);
    expect(parsePaste('Fermi · No. 8\n0.50× score', { now })).toBeNull();
    expect(parsePaste('Fermi · No. 8\n1,001× score', { now })).toBeNull();
    expect(parsePaste('Fermi · No. 8\n27.655× score', { now })).toBeNull();
  });

  test('leaves a Hivemind share unrecognized', () => {
    const paste = [
      '🐝 PlayPinDrop Hivemind #24',
      '⬡⬛🍯🟨🔍',
      '434 / 1000 · Forager',
      'https://playpindrop.app/hivemind?r=tbiv0i31',
    ].join('\n');
    expect(parsePaste(paste, { now })).toBeNull();
    expect(puzzleDate('hivemind', 1)).toBe('2026-10-27');
    expect(puzzleDate('hivemind', 24)).toBe('2026-11-19');
  });

  test('reads a Travle share and keeps the extra guesses', () => {
    const parsed = parsePaste('#travle #1470 +0 🟩🟩✅ https://travle.earth', { now });
    expect(parsed).toMatchObject({
      slug: 'travle',
      puzzle_number: 1470,
      score: 0,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe('🟩🟩✅');
    expect(puzzleDate('travle', 1)).toBe('2022-12-15');
    expect(puzzleDate('travle', 1470)).toBe('2026-12-23');
    expect(puzzleDate('travle', 1471)).toBe('2026-12-24');

    const multiline = parsePaste('#travle #1471 +2\n🟩🟧✅\nhttps://travle.earth', { now });
    expect(multiline).toMatchObject({ slug: 'travle', puzzle_number: 1471, score: 2 });
    expect(multiline.snippet).toBe('🟩🟧✅');
    expect(parsePaste('#travle #1470 +3 (2 away)\n🟩🟩\nhttps://travle.earth', { now })).toBeNull();
    expect(parsePaste('#travle_challenge #12 +1 🟩✅ https://travle.earth/challenge', { now })).toBeNull();
    const missed = parsePaste('#travle #1478 (2 away)\n🟥🟧🟧🟧🟩🟧🟧\nhttps://travle.earth', { now });
    expect(missed).toMatchObject({
      slug: 'travle',
      puzzle_number: 1478,
      score: null,
      guesses: null,
      solved: false,
    });
    expect(missed.snippet).toBe('🟥🟧🟧🟧🟩🟧🟧');
    expect(puzzleDate('travle', 1478)).toBe('2026-12-31');
  });

  test('reads a Noillirk daily climb and keeps the altitude', () => {
    const daily = parsePaste([
      'Noillirk daily #75 - 986m',
      'THE LOW CLOUDS',
      '',
      '⬛🟨🟧⬜🟨⬛⬜',
      '',
      'https://noillirkgame.com/noillirk',
      'Site edition 65e5f0aa · Daily 2026-12-10',
    ].join('\n'), { now });
    expect(daily).toMatchObject({
      slug: 'noillirk',
      puzzle_number: 75,
      score: 986,
      guesses: null,
      solved: true,
    });
    expect(daily.played_on).toBe('2026-12-10');
    expect(daily.snippet).toBe('THE LOW CLOUDS\n⬛🟨🟧⬜🟨⬛⬜');
    expect(daily.snippet).not.toContain('noillirkgame.com');
    expect(daily.snippet).not.toContain('Site edition');

    const perfect = parsePaste([
      'Noillirk daily #54 - 14 km',
      'THE JET STREAM',
      '🟨🟨🟨🟨🟨🟨🟨',
      'Perfect climb. Every answer was the top answer.',
      'https://noillirkgame.com/noillirk',
      'Site edition 65e5f0aa · Daily 2026-11-19',
    ].join('\n'), { now });
    expect(perfect).toMatchObject({ slug: 'noillirk', puzzle_number: 54, score: 14000, played_on: '2026-11-19' });
    expect(perfect.snippet).toContain('Perfect climb');
    expect(puzzleDate('noillirk', 1)).toBe('2026-09-27');
    expect(puzzleDate('noillirk', 97)).toBe('2027-01-01');
    expect(parsePaste([
      'Noillirk - 69m',
      'THE VALLEY',
      '',
      '🟧⬛⬛⬜🟥⬜🟧',
      '',
      'https://noillirkgame.com/noillirk',
      'Site edition 0e1dbdc9 · classic',
    ].join('\n'), { now })).toBeNull();
    expect(parsePaste('Noillirk - 1,922m\nTHE LOW CLOUDS', { now })).toBeNull();
    expect(parsePaste('Noillirk endless - 1,922m\nTHE LOW CLOUDS', { now })).toBeNull();
    expect(parsePaste('Noillirk daily - 1,922m', { now })).toBeNull();
  });

  test('reads a Daily Climb share and files the printed altitude', () => {
    const climb = parsePaste([
      'Noillirk 🎈 The Daily Climb · No. 97 · 1,173m',
      '',
      '⬛⬛🟩🟥🟥🟦🟨',
      '',
      "Climb today's prompts: https://playdaily.org/noillirk",
    ].join('\n'), { now });
    expect(climb).toMatchObject({
      slug: 'noillirk',
      puzzle_number: 97,
      played_on: '2027-01-01',
      score: 1173,
      guesses: null,
      solved: true,
    });
    expect(climb.snippet).toBe('⬛⬛🟩🟥🟥🟦🟨');
    expect(climb.snippet).not.toContain('playdaily.org');

    const perfect = parsePaste([
      'Noillirk 🎈 The Daily Climb · No. 54 · 14 km',
      '🟨🟨🟨🟨🟨🟨🟨',
      "Climb today's prompts: https://playdaily.org/noillirk",
    ].join('\n'), { now });
    expect(perfect).toMatchObject({
      slug: 'noillirk',
      puzzle_number: 54,
      played_on: '2026-11-19',
      score: 14000,
    });

    expect(parsePaste('Noillirk 🎈 Classic · 1,173m\n⬛⬛🟩🟥🟥🟦🟨', { now })).toBeNull();
    expect(parsePaste('Noillirk 🎈 Endless · 1,173m\n⬛⬛🟩🟥🟥🟦🟨', { now })).toBeNull();
    expect(parsePaste('Crowdict #79 · 1,842/2,500\n🟡🔵🟣', { now })).toBeNull();
  });

  test('reads a World Warp share and files it on the upload day', () => {
    const paste = [
      "I got 1 / 5 maps in today’s World Warp!",
      '❌❌✅❌❌',
      'https://geographido.com/world-warp?ref=share',
    ].join('\n');
    const parsed = parsePaste(paste, { now });
    expect(parsed).toMatchObject({
      slug: 'world-warp',
      puzzle_number: 20260927,
      played_on: '2026-09-27',
      score: 1,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe('❌❌✅❌❌');
    expect(parsed.snippet).not.toContain('geographido.com');
    expect(parsePaste("I got 6 / 5 maps in today’s World Warp!", { now })).toBeNull();
  });

  test('reads a MedRare share and keeps the depth total', () => {
    const paste = [
      'MedRare #28 · 215',
      '🩹🦴🩹🔬🫀🩹🩹',
      'Top ~43%',
      'https://medrare.io/',
    ].join('\n');
    const parsed = parsePaste(paste, { now });
    expect(parsed).toMatchObject({
      slug: 'medrare',
      puzzle_number: 28,
      score: 215,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe('🩹🦴🩹🔬🫀🩹🩹');
    expect(parsed.snippet).not.toContain('Top');
    expect(parsed.snippet).not.toContain('medrare.io');
    expect(puzzleDate('medrare', 1)).toBe('2026-10-28');
    expect(puzzleDate('medrare', 28)).toBe('2026-11-24');
    expect(parsePaste('MedRare #0 · 215', { now })).toBeNull();
    expect(parsePaste('MedRare #28 · 1501', { now })).toBeNull();
  });

  test('reads a Blird share and files it on the upload day', () => {
    const solved = parsePaste([
      "I got today's Blird Game in 🐦🐦🐦!",
      '🟩🟩🟩🟩🟩🟩🟩🟩🟩⬜️',
      '🟩🟩⬜️⬜️⬜️⬜️⬜️⬜️⬜️⬜️',
      '🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩',
      'https://app.academy.allaboutbirds.org/blird',
    ].join('\n'), { now, timezone: 'America/New_York' });
    expect(solved).toMatchObject({
      slug: 'blird',
      puzzle_number: 20260927,
      played_on: '2026-09-27',
      score: null,
      guesses: 3,
      solved: true,
    });
    expect(solved.snippet).toContain('🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩');
    expect(solved.snippet).not.toContain('allaboutbirds');

    const missed = parsePaste([
      "Today's Blird Game was challenging!",
      '🟩🟩🟩🟩🟩🟩🟩🟩🟩⬜️',
      '🟩🟩🟩🟩🟩🟩🟩🟩🟩⬜️',
      '🟩🟩🟩🟩⬜️⬜️⬜️⬜️⬜️⬜️',
      '🟩🟩🟩🟩⬜️⬜️⬜️⬜️⬜️⬜️',
      '🟩⬜️⬜️⬜️⬜️⬜️⬜️⬜️⬜️⬜️',
      'https://app.academy.allaboutbirds.org/blird',
    ].join('\n'), { now });
    expect(missed).toMatchObject({
      slug: 'blird',
      puzzle_number: 20260927,
      played_on: '2026-09-27',
      score: null,
      guesses: null,
      solved: false,
    });
    expect(parsePaste("I got today's Blird Game in 🐦🐦🐦🐦🐦🐦!", { now })).toBeNull();
  });

  test('reads a Newyorkcillion share and maps the puzzle day', () => {
    const parsed = parsePaste([
      'Newyorkcillion #3',
      '275 pts · top 34% · niche 57/100',
      '🚇🚇🥯🗽🥯📸🧳',
      'https://www.nykrillion.io/r/3-3345410-66-d1a4c1a64a2e',
    ].join('\n'), { now });
    expect(parsed).toMatchObject({
      slug: 'krillion-nyc',
      puzzle_number: 3,
      score: 275,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toContain('🚇🚇🥯🗽🥯📸🧳');
    expect(parsed.snippet).toContain('top 34% · niche 57/100');
    expect(parsed.snippet).not.toContain('nykrillion');
    expect(puzzleDate('krillion-nyc', 1)).toBe('2026-12-02');
    expect(puzzleDate('krillion-nyc', 3)).toBe('2026-12-04');
    expect(parsePaste('Newyorkcillion #0\n100 pts', { now })).toBeNull();
    expect(parsePaste('Krillion #3 🦐\n275', { now })).toMatchObject({ slug: 'krillion' });
  });

  test('reads Songless single and multi-category shares', () => {
    const { parsePasteResults } = require('../../server/parsers');
    const single = parsePaste([
      'I found the Top Hits song in 0.1 seconds 🤯 [Songless #464]',
      '',
      '🟩⬛⬛⬛⬛',
      '',
      "Play Today's Game: https://less.gg/songless",
    ].join('\n'), { now });
    expect(single).toMatchObject({
      slug: 'songless',
      puzzle_number: 464,
      score: 0.1,
      guesses: null,
      solved: true,
      category: 'top-hits',
    });
    expect(single.snippet).toContain('[Top Hits]');
    expect(puzzleDate('songless', 1)).toBe('2025-08-29');
    expect(puzzleDate('songless', 464)).toBe('2026-12-05');

    const multiPaste = [
      'Songless #464',
      '',
      '🟩⬛⬛⬛⬛ [Top Hits]',
      '🟥🟥⬜⬜🟥 [Pop]',
      '',
      "Play Today's Game: https://less.gg/songless",
    ].join('\n');
    expect(parsePaste(multiPaste, { now })).toBeNull();
    expect(parsePasteResults(multiPaste, { now })).toEqual([
      expect.objectContaining({
        slug: 'songless',
        puzzle_number: 464,
        score: 0.1,
        category: 'top-hits',
      }),
      expect.objectContaining({
        slug: 'songless',
        puzzle_number: 464,
        score: 16,
        category: 'pop',
      }),
    ]);
  });

  test('reads Closest To The Pin from the printed date and drops the link', () => {
    const parsed = parsePaste(
      '⛳ Closest To The Pin · Dec 14 🏈 NFL: 83 🏀 NBA: 0 ⚾ MLB: 99 Total: 182 / 300 https://closest2thepin.app',
      { now: new Date('2026-12-14T18:00:00.000Z') }
    );
    expect(parsed).toMatchObject({
      slug: 'closest-to-the-pin',
      puzzle_number: 20261214,
      played_on: '2026-12-14',
      score: 182,
      guesses: null,
      solved: true,
    });
    expect(parsed.snippet).toBe('🏈 NFL: 83\n🏀 NBA: 0\n⚾ MLB: 99');
    expect(parsed.snippet).not.toMatch(/closest2thepin/);
    const ahead = parsePaste(
      'Closest To The Pin · Dec 20\nNFL: 1\nNBA: 0\nMLB: 0\nTotal: 1 / 300',
      { now: new Date('2026-12-14T18:00:00.000Z') }
    );
    expect(ahead.played_on).toBe('2025-12-20');
    expect(ahead.puzzle_number).toBe(20251220);
    const hockey = parsePaste(
      [
        '⛳ Closest To The Pin · Dec 30',
        '🏒 NHL: 67',
        '🏀 NBA: 42',
        '⚾ MLB: 0',
        'Total: 109 / 300',
        'https://closest2thepin.app',
      ].join('\n'),
      { now: new Date('2026-12-30T18:00:00.000Z') }
    );
    expect(hockey).toMatchObject({
      slug: 'closest-to-the-pin',
      puzzle_number: 20261230,
      played_on: '2026-12-30',
      score: 109,
      guesses: null,
      solved: true,
    });
    expect(hockey.snippet).toBe('🏒 NHL: 67\n🏀 NBA: 42\n⚾ MLB: 0');
    expect(parsePaste(
      'Closest To The Pin · Dec 30\nNFL: 1\nNHL: 2\nNBA: 0\nMLB: 0\nTotal: 3 / 300',
      { now: new Date('2026-12-30T18:00:00.000Z') }
    )).toBeNull();
  });

  test('reads a Scorillion share and files it on the upload day', () => {
    const paste = 'SCORILLION #11 🏟️ 🔥🔥👀🧱👀🫣🥱 330 pts https://scorillion.io';
    const parsed = parsePaste(paste, { now });
    expect(parsed).toMatchObject({
      slug: 'scorillion',
      puzzle_number: 11,
      played_on: '2026-09-27',
      score: 330,
      guesses: null,
      solved: true,
      snippet: '🔥🔥👀🧱👀🫣🥱',
    });
    expect(parsed.snippet).not.toMatch(/scorillion\.io/);
    expect(puzzleDate('scorillion', 11)).toBeNull();
    const evening = parsePaste(paste, {
      now: new Date('2026-09-28T02:00:00.000Z'),
      timezone: 'America/New_York',
    });
    expect(evening.played_on).toBe('2026-09-27');
    expect(parsePaste('SCORILLION #11 🏟️ 🔥🔥👀🧱👀🫣🥱 https://scorillion.io', { now })).toBeNull();
  });

  test('reads Deep Sleeper from the challenge token and rejects a run', () => {
    const paste = [
      'My Deep Sleeper day was Christian Barmore. Better than 80% of fans.',
      '⬜⬜🟩🟨🟨🟨🟩',
      'Beat me: sticktothemodel.com/games/deep-sleeper?c=QSBmcmllbmR-MTU3fkNocmlzdGlhbiBCYXJtb3JlfjM0fm5-M25vYWVo',
    ].join('\n');
    const parsed = parsePaste(paste, { now: new Date('2026-12-19T18:00:00.000Z') });
    expect(parsed).toMatchObject({
      slug: 'deep-sleeper',
      puzzle_number: 35,
      played_on: '2026-12-19',
      score: 157,
      snippet: '⬜⬜🟩🟨🟨🟨🟩',
    });
    expect(puzzleDate('deep-sleeper', 1)).toBe('2026-11-15');
    expect(parsePaste('My Deep Sleeper run: 157 points.\n⬜⬜🟩🟨🟨🟨🟩', {
      now: new Date('2026-12-19T18:00:00.000Z'),
    })).toBeNull();
  });

  test('reads a Glyph share from the printed UTC date', () => {
    const parsed = parsePaste([
      'Glyph 2026-09-27 | 3/4',
      'https://glyph.today/',
      '⬛🔍✅✅⬛⬛',
      '⬛✅✅✅🔑⬛',
      '✅✅✅✅✅✅',
    ].join('\n'), { now });
    expect(parsed).toMatchObject({
      slug: 'glyph',
      puzzle_number: 270,
      played_on: '2026-09-27',
      guesses: 3,
      solved: true,
    });
    expect(puzzleDate('glyph', 1)).toBe('2026-01-01');
    expect(parsePaste('Glyph 2026-09-27 | X/4\n⬛⬛⬛⬛⬛⬛', { now })).toMatchObject({
      slug: 'glyph',
      guesses: null,
      solved: false,
    });
    expect(parsePaste('Glyph Challenge from Ada | 2/4\nhttps://glyph.today/', { now })).toBeNull();
  });

  test('reads Globle, Flagle, and PaintSwirl daily shares', () => {
    const globleNow = new Date('2026-12-29T18:00:00.000Z');
    expect(parsePaste([
      '🌎 Dec 29, 2026 🌍',
      '🔥 1 | Avg. Guesses: 8',
      '⬜⬜🟨🟧⬜⬜🟧🟩 = 8',
      '',
      'https://globle-game.com',
      '#globle',
    ].join('\n'), { now: globleNow })).toMatchObject({
      slug: 'globle',
      puzzle_number: 20261229,
      played_on: '2026-12-29',
      guesses: 8,
      solved: true,
    });
    expect(puzzleDate('globle', 20220126)).toBe('2022-01-26');
    expect(parsePaste([
      'Globle Stats',
      '🌎 Dec 29, 2026 🌍',
      '🔥 1 | Avg. Guesses: 9',
      '⬜🟨⬜🟨🟨🟧🟨🟧',
      '🟩 = 9',
      '',
      'https://globle-game.com',
      '#globle',
    ].join('\n'), { now: globleNow })).toMatchObject({
      slug: 'globle',
      puzzle_number: 20261229,
      played_on: '2026-12-29',
      guesses: 9,
      solved: true,
      snippet: ['🔥 1 | Avg. Guesses: 9', '⬜🟨⬜🟨🟨🟧🟨🟧', '🟩 = 9'].join('\n'),
    });
    expect(parsePaste([
      '🌎 Dec 29, 2026 🌍',
      '🔥 1 | Avg. Guesses: 9',
      '⬜🟨⬜🟨🟨🟧🟨🟧',
      '🟩 = 9',
      'https://globle-game.com',
      '#globle',
    ].join('\n'), { now: globleNow })).toMatchObject({
      slug: 'globle',
      guesses: 9,
      solved: true,
    });
    expect(parsePaste([
      '🌎 Dec 29, 2026 🌍',
      '🔥 1 | Avg. Guesses: 8',
      '⬜⬜🟨🟧⬜⬜🟧⬜ = 8',
      'https://globle-game.com/practice',
      '#globle',
    ].join('\n'), { now: globleNow })).toBeNull();
    expect(parsePaste([
      '🌎 Dec 29, 2026 🌍',
      '🔥 1 | Avg. Guesses: 8',
      '⬜⬜🟨🟧⬜⬜🟧⬜ = 8',
      '#globle',
    ].join('\n'), { now: globleNow })).toBeNull();

    expect(parsePaste([
      '#Flagle #1772 (29.12.2026) 1/6',
      '🟩🟩🟩',
      '🟩🟩🟩',
      '',
      'https://www.flagle.io/?utm_source=share&utm_medium=clipboard',
    ].join('\n'), { now: globleNow })).toMatchObject({
      slug: 'flagle',
      puzzle_number: 1772,
      played_on: '2026-12-29',
      guesses: 1,
      solved: true,
    });
    expect(puzzleDate('flagle', 1)).toBe('2022-02-22');
    expect(puzzleDate('flagle', 1772)).toBe('2026-12-29');
    expect(parsePaste('#Flagle #1772 (29.12.2026) X/6\n🟥🟥🟥\n🟥🟥🟥', { now: globleNow })).toMatchObject({
      slug: 'flagle',
      guesses: null,
      solved: false,
    });
    expect(parsePaste([
      '#Flagle #1772 (29.12.2026) 1/6',
      '🟩🟩🟩',
      '🟩🟩🟩',
      'Can you beat today\'s special game?',
      'https://www.flagle.io',
    ].join('\n'), { now: globleNow })).toBeNull();

    expect(parsePaste([
      'PaintSwirl #33 — 210/300',
      '🟨 52   🟩 87   🟩 71',
      'https://paintswirl.com/',
    ].join('\n'), { now: globleNow })).toMatchObject({
      slug: 'paint-swirl',
      puzzle_number: 33,
      score: 210,
      solved: true,
    });
    expect(puzzleDate('paint-swirl', 1)).toBe('2026-11-27');
    expect(puzzleDate('paint-swirl', 33)).toBe('2026-12-29');
    expect(parsePaste('PaintSwirl #33 — 52/300\n🟨 52', { now: globleNow })).toBeNull();
    expect(parsePaste('PaintSwirl Practice — 80/100\n🟩 80', { now: globleNow })).toBeNull();
  });

  test('reads a solved CineNerdle Original share', () => {
    const cineNow = new Date('2026-12-31T18:00:00.000Z');
    expect(parsePaste([
      'CineNerdle #1520',
      '🟪🟪🟪🟪',
      '🟦🟦🟦🟦',
      '🟥🟥🟥🟥',
      '🟧🟧🟩🟩',
      '',
      'Swaps Left: 6',
      'www.cinenerdle.app',
    ].join('\n'), { now: cineNow })).toMatchObject({
      slug: 'cinenerdle',
      puzzle_number: 1520,
      score: 9,
      solved: true,
    });
    expect(puzzleDate('cinenerdle', 1)).toBe('2022-11-03');
    expect(puzzleDate('cinenerdle', 1520)).toBe('2026-12-31');
    expect(parsePaste([
      'CineNerdle #1520',
      '🟪🟪🟪🟪',
      '🟦🟦🟦⬜',
      '🟥🟥🟥🟥',
      '🟧🟧🟩🟩',
      'Swaps Left: 0',
      'www.cinenerdle.app',
    ].join('\n'), { now: cineNow })).toBeNull();
    expect(parsePaste([
      'CineNerdle #R1292',
      '🟪🟪🟪🟪',
      '🟦🟦🟦🟦',
      '🟥🟥🟥🟥',
      '🟧🟧🟩🟩',
      'Swaps Left: 6',
      'www.cinenerdle.app',
    ].join('\n'), { now: cineNow })).toBeNull();
    expect(parsePaste([
      'CineNerdle #1520',
      '🟪🟪🟪🟪',
      '🟦🟦🟦🟦',
      '🟥🟥🟥🟥',
      '🟧🟧🟩🟩',
      'Swaps Left: 6',
      'www.cinenerdle.app/puzzles/original/1520/abc123',
    ].join('\n'), { now: cineNow })).toBeNull();
  });

  test('leaves a Factoroid share unrecognized', () => {
    const factoroidNow = new Date('2026-12-27T18:00:00.000Z');
    const parseFactoroid = require('../../server/parsers/factoroid').parse;
    const paste = [
      'https://factoroid.io',
      'Sunday, December 27',
      '1000/1000',
      'I reached the Exosphere! 🌕',
    ].join('\n');
    expect(parsePaste(paste, { now: factoroidNow })).toBeNull();
    expect(parseFactoroid(paste, { now: factoroidNow })).toMatchObject({
      slug: 'factoroid',
      puzzle_number: 20261227,
      played_on: '2026-12-27',
      score: 1000,
      guesses: null,
      solved: true,
    });
    expect(parseFactoroid(paste, { now: factoroidNow }).snippet).toBe('1000/1000\nI reached the Exosphere! 🌕');
    expect(puzzleDate('factoroid', 20261227)).toBe('2026-12-27');
    expect(puzzleDate('factoroid', 20261216)).toBe('2026-12-16');

    const mid = parseFactoroid([
      'factoroid.io',
      'Sunday, December 27',
      '400/1000',
      'I reached the Stratosphere! 🎈',
    ].join('\n'), { now: factoroidNow });
    expect(mid).toMatchObject({ slug: 'factoroid', score: 400, puzzle_number: 20261227 });

    const ahead = parseFactoroid([
      'https://factoroid.io',
      'Saturday, December 27',
      '1000/1000',
      'I reached the Exosphere! 🌕',
    ].join('\n'), { now: new Date('2026-12-14T18:00:00.000Z') });
    expect(ahead.played_on).toBe('2025-12-27');
    expect(ahead.puzzle_number).toBe(20251227);

    expect(parseFactoroid([
      'https://factoroid.io',
      'Sunday, December 27',
      '1000/1000',
      'I reached the Stratosphere! 🎈',
    ].join('\n'), { now: factoroidNow })).toBeNull();
    expect(parseFactoroid([
      'https://factoroid.io',
      'Sunday, December 27',
      '1000/500',
      'I reached the Exosphere! 🌕',
    ].join('\n'), { now: factoroidNow })).toBeNull();
    expect(parseFactoroid('Wordle 1,627 4/6\n⬛⬛⬛🟨⬛\n⬛🟨🟨⬛⬛\n🟨⬛⬛⬛⬛\n🟩🟩🟩🟩🟩', { now: factoroidNow })).toBeNull();
    expect(parseFactoroid([
      'Sunday, December 27',
      '1000/1000',
      'I reached the Exosphere! 🌕',
    ].join('\n'), { now: factoroidNow })).toBeNull();
  });

  test('rejects a nonsense string', () => {
    expect(parsePaste('nothing to score here', { now })).toBeNull();
    expect(parsePaste('Krillion ∞ #4 🦐\n400', { now })).toBeNull();
    expect(parsePaste('Size It Up Unlimited · 100 / 200', { now })).toBeNull();
  });
});
