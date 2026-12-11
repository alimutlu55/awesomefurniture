import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { furnidrawSource } from '../../src/app/furnidraw';
import { createEditorState } from '../../src/application/projects/editor-state';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { COLLECTIONS } from '../../src/domain/catalog/collections';
import { knownItems } from '../../src/domain/catalog/known-items';
import { PUBLIC_BUSINESS, platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS } from '../../src/domain/kitchen/kitchen-units';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { parseBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** B66: FurniDraw is one configured studio. Its identity is its profile file; the profile has a studio and nothing else,
 * so the public app's catalog is the registries' own and a new public design saves as before (D3). Own file: it installs
 * a catalog for the whole process. */
const FURNIDRAW_STUDIO = { name: 'FurniDraw', title: 'FurniDraw Studio — Furniture Designer', supportEmail: 'support@furnidraw.com' };

test('furnidraw\'s profile file parses with the codec and holds a studio section and nothing else', () => {
  const json = JSON.parse(readFileSync(new URL('../../src/app/furnidraw-profile.json', import.meta.url), 'utf8'));
  const profile = parseBusinessProfile(json);
  assert.deepEqual(Object.keys(profile).sort(), ['schemaVersion', 'studio']);
  assert.deepEqual(profile.studio, FURNIDRAW_STUDIO);
  const source = furnidrawSource();
  assert.equal(source.business, PUBLIC_BUSINESS);
  assert.equal(source.agreement, undefined);
  assert.deepEqual(source.profile, profile);
});

test('furnidraw resolves with its studio and the registries\' own items, as platformCatalog()', () => {
  const { business, profile } = furnidrawSource();
  const resolved = resolveCatalog(profile, { business });
  assert.ok(resolved.ok);
  assert.deepEqual(resolved.catalog.studio, FURNIDRAW_STUDIO);
  assert.equal(platformCatalog().studio, undefined);
  const own = knownItems(resolved.catalog), platform = knownItems(platformCatalog());
  assert.equal(own.business, platform.business);
  for (const { key } of COLLECTIONS) {
    assert.deepEqual(own.all(key), platform.all(key), key);
    assert.deepEqual(own.offered(key), platform.offered(key), key);
  }
});

test('D3: with furnidraw installed, a new public wardrobe and kitchen unit are the platform catalog\'s', () => {
  const installed = installCatalog(furnidrawSource());
  assert.strictEqual(activeCatalog(), installed);
  assert.deepEqual(installed.studio, FURNIDRAW_STUDIO);
  const port = catalogPort(activeCatalog()), platform = catalogPort(platformCatalog());
  assert.deepEqual(createEditorState(port), createEditorState(platform));
  for (const { key } of KITCHEN_UNITS) {
    assert.deepEqual(stampNewPiece(createKitchenDesign(key), port.stamp), stampNewPiece(createKitchenDesign(key), platform.stamp), key);
  }
});
