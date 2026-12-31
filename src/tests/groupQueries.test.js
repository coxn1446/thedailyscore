const fs = require('fs');
const path = require('path');
const groupQueries = require('../../server/queries/groupQueries');

const migration = fs.readFileSync(
  path.join(__dirname, '../../server/db/migrations/003_game_catalog.sql'),
  'utf8'
);
const schema = fs.readFileSync(path.join(__dirname, '../../server/db/schema.sql'), 'utf8');

describe('group catalog sql', () => {
  test('seeds the four MVP games and their boards', () => {
    const tuples = [
      "('map-tap', 'Map Tap', 'higher', 'score', 'daily', NULL, NULL, '00:00', 1)",
      "('krillion', 'Krillion', 'higher', 'score', 'daily', NULL, NULL, '00:00', 2)",
      "('size-it-up', 'Size it Up', 'higher', 'score', 'daily', NULL, NULL, '00:00', 3)",
      "('wordle', 'Wordle', 'lower', 'guesses', 'weekly', 4, 6, '00:00', 4)",
      "('redactle', 'Redactle', 'lower', 'guesses', 'daily', NULL, NULL, '00:00', 5)",
      "('time-guesser', 'Time Guesser', 'higher', 'score', 'daily', NULL, NULL, '00:00', 6)",
      "('farflung', 'Farflung', 'higher', 'score', 'daily', NULL, NULL, '00:00', 8)",
      "('eraly', 'Eraly', 'higher', 'score', 'daily', NULL, NULL, '00:00', 9)",
      "('fermi', 'Fermi', 'lower', 'score', 'daily', NULL, NULL, '00:00', 10)",
      "('hivemind', 'Hivemind', 'higher', 'score', 'daily', NULL, NULL, '00:00', 11)",
      "('noillirk', 'Noillirk', 'higher', 'score', 'daily', NULL, NULL, '00:00', 12)",
      "('world-warp', 'World Warp', 'higher', 'score', 'daily', NULL, NULL, '00:00', 13)",
      "('medrare', 'MedRare', 'higher', 'score', 'daily', NULL, NULL, '00:00', 14)",
      "('blird', 'Blird', 'lower', 'guesses', 'daily', NULL, 5, '00:00', 15)",
      "('krillion-nyc', 'Krillion (NYC)', 'higher', 'score', 'daily', NULL, NULL, '00:00', 16)",
      "('songless', 'Songless', 'lower', 'score', 'daily', NULL, NULL, '00:00', 17)",
      "('closest-to-the-pin', 'Closest To The Pin', 'higher', 'score', 'daily', NULL, NULL, '00:00', 18)",
      "('scorillion', 'Scorillion', 'higher', 'score', 'daily', NULL, NULL, '00:00', 19)",
      "('deep-sleeper', 'Deep Sleeper', 'higher', 'score', 'daily', NULL, NULL, '00:00', 20)",
      "('glyph', 'Glyph', 'lower', 'guesses', 'daily', NULL, 4, '00:00', 21)",
      "('travle', 'Travle', 'lower', 'score', 'daily', NULL, NULL, '00:00', 22)",
      "('factoroid', 'Factoroid', 'higher', 'score', 'daily', NULL, NULL, '00:00', 23)",
      "('globle', 'Globle', 'lower', 'guesses', 'daily', NULL, NULL, '00:00', 24)",
      "('flagle', 'Flagle', 'lower', 'guesses', 'daily', NULL, 6, '00:00', 25)",
      "('paint-swirl', 'PaintSwirl', 'higher', 'score', 'daily', NULL, NULL, '00:00', 26)",
      "('cinenerdle', 'CineNerdle', 'lower', 'score', 'daily', NULL, NULL, '00:00', 27)",
    ];
    expect(schema).toContain('active BOOLEAN NOT NULL DEFAULT TRUE');
    expect(schema).toContain("UPDATE games SET active = FALSE WHERE slug IN ('hivemind', 'factoroid')");
    for (const tuple of tuples) {
      expect(schema).toContain(tuple);
    }
    expect(migration).toContain("rank_basis = 'score'");
    expect(migration).toContain("rank_basis = 'guesses'");
    expect(migration).toContain('min_entries = 4');
    expect(migration).toContain("'size-it-up', 'Size it Up'");
    expect(schema).not.toContain('Connections');
    expect(schema).not.toContain("('nerdle'");
  });

  test('directories hide archived groups and game toggles update rows', () => {
    expect(groupQueries.listMine).toMatch(/g\.archived = FALSE/);
    expect(groupQueries.listArchived).toMatch(/g\.archived = TRUE/);
    expect(groupQueries.listArchived).toMatch(/m\.role = 'curator'/);
    expect(groupQueries.renameGroup).toMatch(/SET name = \$2/);
    expect(groupQueries.unarchiveGroup).toMatch(/archived = FALSE/);
    expect(groupQueries.listGames).toMatch(/rank_basis/);
    expect(groupQueries.listGroupGames).toMatch(/rank_basis/);
    expect(groupQueries.setGroupGameEnabled).toMatch(/UPDATE group_games/);
    expect(groupQueries.setGroupGameEnabled).not.toMatch(/DELETE/i);
    expect(groupQueries.findUserByExactHandle).toMatch(/handle = \$1/);
    expect(groupQueries.findUserByExactHandle).not.toMatch(/LIKE/i);
  });
});