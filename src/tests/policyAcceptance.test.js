const fs = require('fs');
const path = require('path');
const { CURRENT_PRIVACY_VERSION, CURRENT_TOS_VERSION, needsPolicyAcceptance, postAuthPath } = require('../../server/utils/policyVersions');

describe('policy acceptance gate', () => {
  test('clears stored versions in the migration', () => {
    const sql = fs.readFileSync(
      path.join(__dirname, '../../server/db/migrations/024_clear_policy_acceptance.sql'),
      'utf8'
    );
    expect(sql).toMatch(/UPDATE users/);
    expect(sql).toMatch(/tos_accepted_version = NULL/);
    expect(sql).toMatch(/privacy_accepted_version = NULL/);
    const again = fs.readFileSync(
      path.join(__dirname, '../../server/db/migrations/049_clear_policy_acceptance.sql'),
      'utf8'
    );
    expect(again).toMatch(/tos_accepted_version = NULL/);
    expect(again).toMatch(/privacy_accepted_version = NULL/);
    const content = fs.readFileSync(
      path.join(__dirname, '../../server/db/migrations/056_clear_policy_acceptance.sql'),
      'utf8'
    );
    expect(content).toMatch(/tos_accepted_version = NULL/);
    expect(content).toMatch(/privacy_accepted_version = NULL/);
    const partner = fs.readFileSync(
      path.join(__dirname, '../../server/db/migrations/064_clear_policy_acceptance.sql'),
      'utf8'
    );
    expect(partner).toMatch(/tos_accepted_version = NULL/);
    expect(partner).toMatch(/privacy_accepted_version = NULL/);
    const location = fs.readFileSync(
      path.join(__dirname, '../../server/db/migrations/075_news_engagement_alerts_and_updates.sql'),
      'utf8'
    );
    expect(location).toMatch(/privacy_accepted_version = NULL/);
  });

  test('sends a reader who has not accepted the current policies to the agreement page', () => {
    const reader = {
      handle: 'ada',
      needs_handle: false,
      needs_tos_acceptance: true,
      needs_privacy_acceptance: true,
    };
    expect(CURRENT_TOS_VERSION).toBe('2026-12-27');
    expect(CURRENT_PRIVACY_VERSION).toBe('2026-12-31');
    expect(needsPolicyAcceptance(reader)).toBe(true);
    expect(postAuthPath(reader)).toBe('/');
    expect(postAuthPath({ handle: 'ada', needs_handle: false })).toBe('/');
    expect(postAuthPath({ handle: null, needs_handle: true, needs_tos_acceptance: true })).toBe('/register');
  });
});
