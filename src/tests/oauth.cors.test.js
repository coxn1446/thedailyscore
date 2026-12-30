const oauthService = require('../../server/services/oauthService');

describe('oauth cors', () => {
  test('allows the Factoroid origin and keeps other origins off partner routes', async () => {
    await expect(oauthService.isAllowedPartnerOrigin('https://factoroid.io')).resolves.toBe(true);
    await expect(oauthService.isAllowedPartnerOrigin('https://thedailyscore.site')).resolves.toBe(false);
    await expect(oauthService.isAllowedPartnerOrigin('https://evil.example')).resolves.toBe(false);
  });
});
