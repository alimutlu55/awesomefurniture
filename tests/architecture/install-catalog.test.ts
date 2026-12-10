import assert from 'node:assert/strict';
import test from 'node:test';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { CURRENT_PROFILE_VERSION } from '../../src/domain/catalog/business-profile';
import type { CatalogSource } from '../../src/domain/catalog/active-catalog';

test('installCatalog returns the catalog it installs, and the same one again for the same source (B79)', () => {
  const source: CatalogSource = { business: 'acme', profile: { schemaVersion: CURRENT_PROFILE_VERSION } };
  const catalog = installCatalog(source);
  assert.equal(catalog.business, 'acme');
  assert.equal(activeCatalog(), catalog);
  assert.equal(installCatalog(structuredClone(source)), catalog);
  assert.throws(() => installCatalog({ ...source, business: 'other' }), /A different catalog is already installed for acme/);
});
