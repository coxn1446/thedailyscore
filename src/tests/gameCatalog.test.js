import { GAME_LINKS, gameMark, gamesByGenre } from '../helpers/gameCatalog';

describe('gameCatalog', () => {
  test('names the catalog games and their marks', () => {
    expect(GAME_LINKS.map((game) => [game.slug, game.mark, game.href])).toEqual([
      ['map-tap', '🌐', 'https://maptap.gg'],
      ['krillion', '🦐', 'https://krillion.io'],
      ['size-it-up', '📈', 'https://magnitudle.com/size-it-up'],
      ['wordle', '🟩', 'https://www.nytimes.com/games/wordle/index.html'],
      ['redactle', '⬛', 'https://redactle.net'],
      ['time-guesser', '🕰️', 'https://timeguessr.com'],
      ['semantle', '🔤', 'https://semantle.com'],
      ['farflung', '📍', 'https://farflung.game'],
      ['eraly', '⏳', 'https://eraly.io'],
      ['fermi', '🧮', 'https://fermi.gg'],
      ['paint-swirl', '🎨', 'https://paintswirl.com'],
      ['noillirk', '🎈', 'https://playdaily.org/noillirk'],
      ['world-warp', '🗺️', 'https://geographido.com/world-warp'],
      ['travle', '🌍', 'https://travle.earth'],
      ['globle', '🌎', 'https://globle-game.com'],
      ['flagle', '🏳️', 'https://www.flagle.io'],
      ['medrare', '🩹', 'https://medrare.io/'],
      ['blird', '🐦', 'https://app.academy.allaboutbirds.org/blird'],
      ['krillion-nyc', '🗽', 'https://www.newyorkcillion.com/'],
      ['songless', '🎵', 'https://lessgames.com/songless'],
      ['closest-to-the-pin', '⛳', 'https://closest2thepin.app'],
      ['scorillion', '🏟️', 'https://scorillion.io'],
      ['deep-sleeper', '🏈', 'https://sticktothemodel.com/games/deep-sleeper'],
      ['glyph', '🜁', 'https://glyph.today/'],
      ['cinenerdle', '🎬', 'https://www.cinenerdle.app/'],
    ]);
    expect(gameMark('krillion')).toBe('🦐');
    expect(gameMark('missing')).toBe('');
  });

  test('groups the catalog by genre', () => {
    expect(gamesByGenre(GAME_LINKS).map((genre) => [genre.name, genre.games.map((game) => game.slug)])).toEqual([
      ['Geography', ['map-tap', 'time-guesser', 'farflung', 'world-warp', 'travle', 'globle', 'flagle']],
      ['Words', ['wordle', 'redactle', 'semantle', 'glyph']],
      ['Logic', ['size-it-up', 'fermi', 'paint-swirl']],
      ['History', ['eraly']],
      ['Trivia', ['krillion', 'noillirk', 'krillion-nyc']],
      ['Sports', ['closest-to-the-pin', 'scorillion', 'deep-sleeper']],
      ['Medical', ['medrare']],
      ['Nature', ['blird']],
      ['Music', ['songless']],
      ['Film / TV', ['cinenerdle']],
    ]);
  });

  test('orders genre sections by plays', () => {
    expect(gamesByGenre(GAME_LINKS, [
      { slug: 'krillion', plays: 40, players: 12 },
      { slug: 'wordle', plays: 10, players: 8 },
      { slug: 'map-tap', plays: 6, players: 4 },
    ]).map((genre) => genre.name)).toEqual([
      'Trivia',
      'Words',
      'Geography',
      'Logic',
      'History',
      'Sports',
      'Medical',
      'Nature',
      'Music',
      'Film / TV',
    ]);
  });
});
