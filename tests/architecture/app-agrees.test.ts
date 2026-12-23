import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appAgrees, appFeatures } from '../../src/app/audience';
import type { PageCatalog } from '../../src/app/page-catalog';
import { catalogFromSource, type CatalogSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { siteEntry } from '../../scripts/lib/site-entry';

/** B88: what tells furnidraw from a business is the page catalog's agreement, read by `appAgrees`. */
const KEYS = ['analytics', 'account', 'marketing-site', 'price-estimates'] as const;

const business = (id: string): CatalogSource => {
  const record = (JSON.parse(readFileSync('tests/fixtures/businesses/directory.json', 'utf8')) as { businesses: { id: string; profile: string; agreement: CatalogSource['agreement']; assets: string }[] })
    .businesses.find(b => b.id === id)!;
  const profile = parseBusinessProfile(JSON.parse(readFileSync('tests/fixtures/businesses/' + record.profile, 'utf8')));
  return { business: id, profile, agreement: record.agreement, assets: '/' + record.assets };
};
const pageOf = (source: CatalogSource): PageCatalog => {
  const catalog = catalogFromSource(source);
  return { source, catalog, studioCtx: studioContext(catalog, source) };
};
const agrees = (page: PageCatalog | null) => Object.fromEntries(KEYS.map(key => [key, appAgrees(page, key)]));

test('furnidraw\'s own entry agrees analytics, accounts, the marketing site and price estimates', async () => {
  const page = pageOf((await siteEntry()).source);
  assert.deepEqual({ ...agrees(page), priceEstimatesOn: appFeatures(page, null).on('price-estimates') }, {
    analytics: true, account: true, 'marketing-site': true, 'price-estimates': true, priceEstimatesOn: true,
  });
});

// Since B38 a pilot record may agree accounts (cloud saving) and analytics: joinery agrees both, kitchen-studio accounts
// only, minimal neither. The operator grants stay off.
for (const [id, account, analytics] of [['joinery', true, true], ['kitchen-studio', true, false], ['minimal', false, false]] as const) {
  test(`${id}, from the pilot directory, agrees ${[account && 'accounts', analytics && 'analytics'].filter(Boolean).join(' and ') || 'none of them'}`, () => {
    const page = pageOf(business(id));
    assert.deepEqual({ ...agrees(page), priceEstimatesOn: appFeatures(page, null).on('price-estimates') }, {
      analytics, account, 'marketing-site': false, 'price-estimates': false, priceEstimatesOn: false,
    });
  });
}

test('before the page\'s catalog is resolved, or when its entry did not resolve, nothing is agreed (fails closed)', () => {
  assert.deepEqual(agrees(null), { analytics: false, account: false, 'marketing-site': false, 'price-estimates': false });
  assert.throws(() => pageOf({ business: 'broken', profile: { schemaVersion: 1, studio: { name: '<broken>' } } as never }), /Invalid catalog/);
});
