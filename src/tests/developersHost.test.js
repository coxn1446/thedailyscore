import { developersSiteUrl, isDevelopersHost } from '../helpers/developersHost';

describe('developers host', () => {
  test('recognizes the developers hosts', () => {
    expect(isDevelopersHost('developers.thedailyscore.site')).toBe(true);
    expect(isDevelopersHost('developers.localhost')).toBe(true);
    expect(isDevelopersHost('thedailyscore.site')).toBe(false);
    expect(isDevelopersHost('localhost')).toBe(false);
  });

  test('sends local readers to developers.localhost', () => {
    expect(developersSiteUrl()).toBe('http://developers.localhost:3001');
  });
});
