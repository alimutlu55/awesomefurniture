import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { activeCatalog, installCatalog, installedCatalogSource } from '../../src/domain/catalog/active-catalog';
import { NO_CATALOG } from '../../src/domain/catalog/installed-items';
import { PUBLIC_BUSINESS, platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { piecePreset } from '../../src/domain/furniture/piece-presets';
import { hardwareVariant } from '../../src/domain/hardware/piece-variants';
import { unitTypeOf } from '../../src/domain/kitchen/kitchen-unit-types';
import { findAccessoryFinish } from '../../src/domain/materials/configured-materials';
import { findDecor, getDecor, knownDecors } from '../../src/domain/materials/decor-catalog';
import { frontStyle } from '../../src/domain/wardrobe/front-styles';
import { findHandleFinish, findHandleKind, handleKind } from '../../src/domain/wardrobe/handles';
import { findHinge, hinge } from '../../src/domain/wardrobe/hinges';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { completeProfile } from '../helpers/complete-profile';

/** B87: nothing falls back to the platform. Runs first, before this file installs anything. */
test('an uninstalled runtime has no catalog: the catalog and every id lookup throw', () => {
  const noCatalog = { message: NO_CATALOG };
  assert.equal(NO_CATALOG, 'No studio catalog is installed.');
  assert.throws(() => activeCatalog(), noCatalog);
  assert.throws(() => findHinge('standard'), noCatalog);
  assert.throws(() => hinge('standard'), noCatalog);
  // An own hinge's id never reads as the platform's first hinge.
  assert.throws(() => hinge('b:joinery:blum-110'), noCatalog);
  assert.throws(() => findHandleKind('bar'), noCatalog);
  assert.throws(() => handleKind('bar'), noCatalog);
  assert.throws(() => frontStyle('slab'), noCatalog);
  assert.throws(() => findDecor('egger-h1145-st10'), noCatalog);
  assert.throws(() => getDecor('egger-h1145-st10'), noCatalog);
  assert.throws(() => knownDecors(), noCatalog);
  assert.throws(() => findHandleFinish('brushed_brass'), noCatalog);
  assert.throws(() => findAccessoryFinish('matte_black'), noCatalog);
  assert.throws(() => piecePreset('b:joinery:oak-chest'), noCatalog);
  assert.throws(() => unitTypeOf({ unit: 'base', unitType: 'b:kitchen-studio:b45' }), noCatalog);
  // An own variant of a hardware entry with a collection (the legs), through hardwareVariant → variantById.
  assert.throws(() => hardwareVariant('leg', 'b:joinery:sockel-120'), noCatalog);
  // A platform unit's own type and an entry's platform variant need no catalog.
  assert.equal(unitTypeOf({ unit: 'base' }).id, 'base');
  // A platform preset is the registry's own entry, not a lookup in a catalog.
  assert.equal(piecePreset('chest')?.id, 'chest');
  assert.equal(installedCatalogSource(), undefined);
});

test('a catalog resolves with nothing installed: the platform\'s and a business\'s own items', () => {
  assert.equal(platformCatalog().business, PUBLIC_BUSINESS);
  assert.match(PUBLIC_BUSINESS, /^furnidraw$/);
  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
  const joinery = resolveCatalog(profile, { business: 'joinery', assets: '/business-assets/' });
  assert.ok(joinery.ok, joinery.ok ? '' : JSON.stringify(joinery.problems));
  assert.equal(joinery.catalog.collections.get('hinges').get('b:joinery:blum-110')?.layer, 'own');
  // Resolving installs nothing.
  assert.throws(() => activeCatalog(), { message: NO_CATALOG });
  assert.throws(() => findHinge('standard'), { message: NO_CATALOG });
  assert.equal(installedCatalogSource(), undefined);
});

test('install validates the whole profile and accepts only equivalent repeat installs', () => {
  assert.throws(() => installCatalog({
    business: 'test-shop', profile: completeProfile({ studio: { name: '<test>' }, parameters: { plinthHeight: { max: 99 } },
    }),
  }), /studio\.name:.*parameters\.plinthHeight\.max:/);
  assert.equal(installedCatalogSource(), undefined);

  const source = { business: 'test-shop', profile: completeProfile({ studio: { name: 'Test shop', language: 'en' } }) } as const;
  installCatalog(source);
  const catalog = activeCatalog();
  // The same profile with its keys in another order (B91: the whole complete profile).
  const reordered = Object.fromEntries(Object.entries(source.profile).reverse().map(([key, value]) =>
    [key, key === 'studio' ? Object.fromEntries(Object.entries(value as object).reverse()) : value]));
  installCatalog({ profile: reordered as typeof source.profile, business: source.business });
  assert.strictEqual(activeCatalog(), catalog);
  assert.deepEqual(installedCatalogSource(), source);
  assert.throws(() => installCatalog({ ...source, business: 'other-shop' }), /different catalog/);
  assert.throws(() => installCatalog({ ...source, profile: completeProfile() }), /different catalog/);
});

test('catalog resolution rejects unsupported versions and platform lookups reject misspelled keys', () => {
  const result = resolveCatalog({ ...completeProfile({}), schemaVersion: 2 } as never, { business: PUBLIC_BUSINESS });
  assert.ok(!result.ok);
  assert.deepEqual(result.problems.map(problem => problem.path), ['schemaVersion']);

  // @ts-expect-error Platform parameter keys must be spelled correctly.
  assert.throws(() => platformCatalog().parameters.get('plinthHeigth'), /Unknown parameter/);
  // @ts-expect-error Platform collection keys must be spelled correctly.
  assert.throws(() => platformCatalog().collections.get('materails'), /Unknown collection/);
});
