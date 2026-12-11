import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

/**
 * B88: what tells furnidraw from a business is the installed catalog's agreement, read by `appAgrees`. A runtime installs
 * one catalog for good, so each case runs in its own process.
 */
const KEYS = ['analytics', 'account', 'marketing-site', 'price-estimates'] as const;

function agreesAfter(install: string): Record<string, boolean | string> {
  const code = `
    import { readFileSync } from 'node:fs';
    import { installCatalog } from './src/domain/catalog/active-catalog.ts';
    import { appAgrees, appFeatures } from './src/app/audience.ts';
    import { siteEntry } from './scripts/lib/site-entry.ts';
    import { parseBusinessProfile } from './src/infrastructure/serialization/business-profile-codec.ts';
    const business = id => {
      const record = JSON.parse(readFileSync('tests/fixtures/businesses/directory.json', 'utf8')).businesses.find(b => b.id === id);
      const profile = parseBusinessProfile(JSON.parse(readFileSync('tests/fixtures/businesses/' + record.profile, 'utf8')));
      return { business: id, profile, agreement: record.agreement, assets: '/' + record.assets };
    };
    void siteEntry; void business;
    ${install}
    const out = Object.fromEntries(${JSON.stringify(KEYS)}.map(key => [key, appAgrees(key)]));
    out.priceEstimatesOn = appFeatures(null).on('price-estimates');
    process.stdout.write(JSON.stringify(out));
  `;
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('furnidraw\'s own entry agrees analytics, accounts, the marketing site and price estimates', () => {
  assert.deepEqual(agreesAfter('installCatalog((await siteEntry()).source);'), {
    analytics: true, account: true, 'marketing-site': true, 'price-estimates': true, priceEstimatesOn: true,
  });
});

// Since B38 a pilot record may agree accounts (cloud saving): joinery and kitchen-studio do, minimal does not.
for (const [id, account] of [['joinery', true], ['kitchen-studio', true], ['minimal', false]] as const) {
  test(`${id}, from the pilot directory, agrees ${account ? 'accounts only' : 'none of them'}`, () => {
    assert.deepEqual(agreesAfter(`installCatalog(business('${id}'));`), {
      analytics: false, account, 'marketing-site': false, 'price-estimates': false, priceEstimatesOn: false,
    });
  });
}

test('with nothing installed, or after an install that threw, nothing is agreed (fails closed)', () => {
  const none = { analytics: false, account: false, 'marketing-site': false, 'price-estimates': false };
  const { priceEstimatesOn: _unused, ...empty } = agreesAfter('');
  assert.deepEqual(empty, none);
  const { priceEstimatesOn: _also, ...broken } = agreesAfter(
    `try { installCatalog({ business: 'broken', profile: { schemaVersion: 1, studio: { name: '<broken>' } } }); } catch {}`);
  assert.deepEqual(broken, none);
});
