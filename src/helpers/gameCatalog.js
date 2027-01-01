import mapTapLogo from '../assets/gamelogos/maptap.png';
import krillionLogo from '../assets/gamelogos/krillion.png';
import sizeItUpLogo from '../assets/gamelogos/sizeitup.png';
import wordleLogo from '../assets/gamelogos/wordle-logo.png';
import redactleLogo from '../assets/gamelogos/redactle.png';
import timeGuesserLogo from '../assets/gamelogos/timeguesser.png';
import semantleLogo from '../assets/gamelogos/semantle.png';
import farflungLogo from '../assets/gamelogos/farflung.png';
import eralyLogo from '../assets/gamelogos/eraly.png';
import fermiLogo from '../assets/gamelogos/fermi.png';
import noillirkLogo from '../assets/gamelogos/noillirk.png';
import worldWarpLogo from '../assets/gamelogos/worldwarp.png';
import medRareLogo from '../assets/gamelogos/medrare.png';
import blirdLogo from '../assets/gamelogos/blird.png';
import krillionNycLogo from '../assets/gamelogos/krillion-nyc.png';
import songlessLogo from '../assets/gamelogos/songless.png';
import deepSleeperLogo from '../assets/gamelogos/deepsleeper.png';
import glyphLogo from '../assets/gamelogos/glyph.png';
import globleLogo from '../assets/gamelogos/globle.png';
import flagleLogo from '../assets/gamelogos/flagle.png';
import paintSwirlLogo from '../assets/gamelogos/paint-swirl.png';
import cinenerdleLogo from '../assets/gamelogos/cinenerdle.png';

export const GAME_GENRES = [
  { id: 'geography', name: 'Geography' },
  { id: 'words', name: 'Words' },
  { id: 'logic', name: 'Logic' },
  { id: 'history', name: 'History' },
  { id: 'trivia', name: 'Trivia' },
  { id: 'sports', name: 'Sports' },
  { id: 'medical', name: 'Medical' },
  { id: 'nature', name: 'Nature' },
  { id: 'music', name: 'Music' },
  { id: 'film-tv', name: 'Film / TV' },
];

export const GAME_LINKS = [
  { slug: 'map-tap', name: 'Map Tap', mark: '🌐', href: 'https://maptap.gg', logo: mapTapLogo, genre: 'geography' },
  { slug: 'krillion', name: 'Krillion', mark: '🦐', href: 'https://krillion.io', logo: krillionLogo, genre: 'trivia' },
  { slug: 'size-it-up', name: 'Size it Up', mark: '📈', href: 'https://magnitudle.com/size-it-up', logo: sizeItUpLogo, genre: 'logic' },
  { slug: 'wordle', name: 'Wordle', mark: '🟩', href: 'https://www.nytimes.com/games/wordle/index.html', logo: wordleLogo, genre: 'words' },
  { slug: 'redactle', name: 'Redactle', mark: '⬛', href: 'https://redactle.net', logo: redactleLogo, genre: 'words' },
  { slug: 'time-guesser', name: 'Time Guesser', mark: '🕰️', href: 'https://timeguessr.com', logo: timeGuesserLogo, genre: 'geography' },
  { slug: 'semantle', name: 'Semantle', mark: '🔤', href: 'https://semantle.com', logo: semantleLogo, genre: 'words' },
  { slug: 'farflung', name: 'Farflung', mark: '📍', href: 'https://farflung.game', logo: farflungLogo, genre: 'geography' },
  { slug: 'eraly', name: 'Eraly', mark: '⏳', href: 'https://eraly.io', logo: eralyLogo, genre: 'history' },
  { slug: 'fermi', name: 'Fermi', mark: '🧮', href: 'https://fermi.gg', logo: fermiLogo, genre: 'logic' },
  { slug: 'paint-swirl', name: 'PaintSwirl', mark: '🎨', href: 'https://paintswirl.com', logo: paintSwirlLogo, genre: 'logic' },
  { slug: 'noillirk', name: 'Noillirk', mark: '🎈', href: 'https://playdaily.org/noillirk', logo: noillirkLogo, genre: 'trivia' },
  { slug: 'world-warp', name: 'World Warp', mark: '🗺️', href: 'https://geographido.com/world-warp', logo: worldWarpLogo, genre: 'geography' },
  { slug: 'travle', name: 'Travle', mark: '🌍', href: 'https://travle.earth', genre: 'geography' },
  { slug: 'globle', name: 'Globle', mark: '🌎', href: 'https://globle-game.com', logo: globleLogo, genre: 'geography' },
  { slug: 'flagle', name: 'Flagle', mark: '🏳️', href: 'https://www.flagle.io', logo: flagleLogo, genre: 'geography' },
  { slug: 'medrare', name: 'MedRare', mark: '🩹', href: 'https://medrare.io/', logo: medRareLogo, genre: 'medical' },
  { slug: 'blird', name: 'Blird', mark: '🐦', href: 'https://app.academy.allaboutbirds.org/blird', logo: blirdLogo, genre: 'nature' },
  { slug: 'krillion-nyc', name: 'Krillion (NYC)', mark: '🗽', href: 'https://www.newyorkcillion.com/', logo: krillionNycLogo, genre: 'trivia' },
  { slug: 'songless', name: 'Songless', mark: '🎵', href: 'https://lessgames.com/songless', logo: songlessLogo, genre: 'music' },
  { slug: 'closest-to-the-pin', name: 'Closest To The Pin', mark: '⛳', href: 'https://closest2thepin.app', genre: 'sports' },
  { slug: 'scorillion', name: 'Scorillion', mark: '🏟️', href: 'https://scorillion.io', genre: 'sports' },
  { slug: 'deep-sleeper', name: 'Deep Sleeper', mark: '🏈', href: 'https://sticktothemodel.com/games/deep-sleeper', logo: deepSleeperLogo, genre: 'sports' },
  { slug: 'glyph', name: 'Glyph', mark: '🜁', href: 'https://glyph.today/', logo: glyphLogo, genre: 'words' },
  { slug: 'cinenerdle', name: 'CineNerdle', mark: '🎬', href: 'https://www.cinenerdle.app/', logo: cinenerdleLogo, genre: 'film-tv' },
];

export const gameMark = (slug) => GAME_LINKS.find((game) => game.slug === slug)?.mark || '';

export const gameLogo = (slug) => GAME_LINKS.find((game) => game.slug === slug)?.logo || '';

export const gameHref = (slug) => GAME_LINKS.find((game) => game.slug === slug)?.href || '';

export const gameGenre = (slug) => GAME_LINKS.find((game) => game.slug === slug)?.genre || '';

const playerCount = (row) => {
  if (row?.players == null) return 0;
  if (typeof row.players === 'object') return Number(row.players.all) || 0;
  return Number(row.players) || 0;
};

const popularityMap = (popularity, games) => {
  const map = new Map();
  const rows = Array.isArray(popularity) ? popularity : games;
  for (const row of rows || []) {
    if (!row?.slug) continue;
    map.set(row.slug, {
      plays: Number(row.plays) || 0,
      players: playerCount(row),
    });
  }
  if (popularity instanceof Map) {
    for (const [slug, row] of popularity.entries()) {
      map.set(slug, {
        plays: Number(row?.plays) || 0,
        players: playerCount(row),
      });
    }
  }
  return map;
};

export const gamesByGenre = (games = [], popularity) => {
  const counts = popularityMap(popularity, games);
  const ranked = [...counts.values()].some((row) => row.plays > 0 || row.players > 0);
  const grouped = GAME_GENRES.map((genre, index) => {
    const list = games.filter((game) => (game.genre || gameGenre(game.slug)) === genre.id);
    const totals = GAME_LINKS.filter((game) => game.genre === genre.id).reduce((sum, game) => {
      const row = counts.get(game.slug) || {};
      return {
        plays: sum.plays + (Number(row.plays) || 0),
        players: sum.players + (Number(row.players) || 0),
      };
    }, { plays: 0, players: 0 });
    return { ...genre, games: list, plays: totals.plays, players: totals.players, index };
  }).filter((genre) => genre.games.length);
  if (ranked) {
    grouped.sort((a, b) => b.plays - a.plays || b.players - a.players || a.index - b.index);
  }
  const known = new Set(GAME_GENRES.map((genre) => genre.id));
  const rest = games.filter((game) => !known.has(game.genre || gameGenre(game.slug)));
  if (rest.length) grouped.push({ id: 'other', name: 'Other', games: rest });
  return grouped.map(({ plays, players, index, ...genre }) => genre);
};
