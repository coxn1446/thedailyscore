const fs = require('fs');
const path = require('path');

const schema = fs.readFileSync(path.join(__dirname, '../../server/db/schema.sql'), 'utf8');
const migration = fs.readFileSync(
  path.join(__dirname, '../../server/db/migrations/052_score_mentions.sql'),
  'utf8'
);

describe('score updated_at stamp', () => {
  test('keeps updated_at when only the caption or picture changes', () => {
    expect(schema).toContain('FUNCTION set_scores_updated_at()');
    expect(schema).toContain('EXECUTE FUNCTION set_scores_updated_at()');
    expect(migration).toContain('NEW.updated_at = OLD.updated_at');
    expect(migration).not.toMatch(/NEW\.caption IS DISTINCT FROM/);
    expect(migration).not.toMatch(/NEW\.image_url IS DISTINCT FROM/);
    expect(migration).toContain('NEW.snippet IS DISTINCT FROM OLD.snippet');
    expect(migration).toContain('NEW.genres IS DISTINCT FROM OLD.genres');
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS score_mentions');
  });
});
