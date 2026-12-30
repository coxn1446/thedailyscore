const { clientUrlForRequest } = require('../../server/utils/developersHost');
const { getGoogleCallbackURL } = require('../../server/utils/googleOAuthPassportOptions');

describe('Google callback host', () => {
  test('returns developers.localhost when the forwarded host is the developers site', () => {
    const req = {
      hostname: 'localhost',
      headers: {
        host: 'localhost:8080',
        'x-forwarded-host': 'developers.localhost:3001',
        'x-forwarded-port': '3001',
      },
    };
    expect(clientUrlForRequest(req, 'http://localhost:3000')).toBe('http://developers.localhost:3001');
    expect(getGoogleCallbackURL({ req, defaultClientUrl: 'http://localhost:3000' }))
      .toBe('http://developers.localhost:3001/api/auth/google/callback');
  });

  test('returns the developers production callback', () => {
    const req = {
      hostname: 'developers.thedailyscore.site',
      headers: { host: 'developers.thedailyscore.site' },
    };
    expect(getGoogleCallbackURL({ req, defaultClientUrl: 'https://thedailyscore.site' }))
      .toBe('https://developers.thedailyscore.site/api/auth/google/callback');
  });

  test('falls back to the main site client URL', () => {
    const req = {
      hostname: 'localhost',
      headers: { host: 'localhost:8080' },
    };
    expect(getGoogleCallbackURL({ req, defaultClientUrl: 'http://localhost:3000' }))
      .toBe('http://localhost:3000/api/auth/google/callback');
  });
});
