const mapTap = require('./mapTap');
const krillion = require('./krillion');
const sizeItUp = require('./sizeItUp');
const wordle = require('./wordle');
const redactle = require('./redactle');
const timeGuesser = require('./timeGuesser');
const semantle = require('./semantle');
const farflung = require('./farflung');
const eraly = require('./eraly');
const fermi = require('./fermi');
const noillirk = require('./noillirk');
const worldWarp = require('./worldWarp');
const medRare = require('./medRare');
const blird = require('./blird');
const krillionNyc = require('./krillionNyc');
const songless = require('./songless');
const closestToThePin = require('./closestToThePin');
const scorillion = require('./scorillion');
const deepSleeper = require('./deepSleeper');
const glyph = require('./glyph');
const travle = require('./travle');
const globle = require('./globle');
const flagle = require('./flagle');
const paintSwirl = require('./paintSwirl');
const cinenerdle = require('./cinenerdle');

// A later game is a catalog row plus one module added here.
const parsers = new Map([
  [mapTap.slug, mapTap],
  [krillion.slug, krillion],
  [sizeItUp.slug, sizeItUp],
  [wordle.slug, wordle],
  [redactle.slug, redactle],
  [timeGuesser.slug, timeGuesser],
  [semantle.slug, semantle],
  [farflung.slug, farflung],
  [eraly.slug, eraly],
  [fermi.slug, fermi],
  [noillirk.slug, noillirk],
  [worldWarp.slug, worldWarp],
  [medRare.slug, medRare],
  [blird.slug, blird],
  [krillionNyc.slug, krillionNyc],
  [songless.slug, songless],
  [closestToThePin.slug, closestToThePin],
  [scorillion.slug, scorillion],
  [deepSleeper.slug, deepSleeper],
  [glyph.slug, glyph],
  [travle.slug, travle],
  [globle.slug, globle],
  [flagle.slug, flagle],
  [paintSwirl.slug, paintSwirl],
  [cinenerdle.slug, cinenerdle],
]);

const otherGameMatch = (text, options = {}) => {
  for (const parser of parsers.values()) {
    if (parser.slug === songless.slug) continue;
    if (parser.parse(text, options)) return true;
  }
  return false;
};

const parsePaste = (text, options = {}) => {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const found = [];
  for (const parser of parsers.values()) {
    const result = parser.parse(trimmed, options);
    if (result) found.push(result);
  }
  if (found.length !== 1) return null;
  return found[0];
};

// Songless can file several category rows from one share. Other games stay one-to-one.
const parsePasteResults = (text, options = {}) => {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const batch = songless.parseAll(trimmed, options);
  if (batch?.length) {
    if (otherGameMatch(trimmed, options)) return null;
    return batch;
  }
  const one = parsePaste(trimmed, options);
  return one ? [one] : null;
};

module.exports = { parsers, parsePaste, parsePasteResults, songless };
