import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { knownItems } from '../../src/domain/catalog/known-items';
import { PUBLIC_BUSINESS, platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { piecePreset } from '../../src/domain/furniture/piece-presets';
import { unitTypeOf } from '../../src/domain/kitchen/kitchen-unit-types';
import { findDecor } from '../../src/domain/materials/decor-catalog';
import { findHinge } from '../../src/domain/wardrobe/hinges';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { completeProfile } from '../helpers/complete-profile';
import { PLATFORM_KNOWN } from '../helpers/platform-catalog';

const joineryProfile = () => deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));

/** B87: a lookup reads only the items it is given; nothing falls back to the platform or to another catalog. */
test('a lookup answers from the items it is passed: a business\'s own id is unknown to the platform\'s items', () => {
  const joinery = knownItems(catalogFromSource({ business: 'joinery', profile: joineryProfile(), assets: '/businesses/joinery/' }));
  assert.equal(findHinge('b:joinery:blum-110', PLATFORM_KNOWN), undefined);
  assert.equal(findHinge('b:joinery:blum-110', joinery)?.key, 'b:joinery:blum-110');
  assert.equal(piecePreset('b:joinery:oak-chest', PLATFORM_KNOWN), undefined);
  assert.ok(piecePreset('b:joinery:oak-chest', joinery));
  assert.equal(findDecor('b:joinery:oak', PLATFORM_KNOWN), undefined);
  assert.ok(findDecor('b:joinery:oak', joinery));
  // A platform unit's own type and a platform preset are the registry's own entries.
  assert.equal(unitTypeOf({ unit: 'base' }, PLATFORM_KNOWN).id, 'base');
  assert.equal(piecePreset('chest', PLATFORM_KNOWN)?.id, 'chest');
});

test('catalogs from several sources live side by side in one runtime, each with its own items', () => {
  assert.equal(platformCatalog().business, PUBLIC_BUSINESS);
  assert.match(PUBLIC_BUSINESS, /^furnidraw$/);
  const joinery = catalogFromSource({ business: 'joinery', profile: joineryProfile(), assets: '/business-assets/' });
  const shop = catalogFromSource({ business: 'test-shop', profile: completeProfile({ studio: { name: 'Test shop', language: 'en' } }) });
  assert.equal(joinery.collections.get('hinges').get('b:joinery:blum-110')?.layer, 'own');
  assert.equal(shop.collections.get('hinges').get('b:joinery:blum-110'), undefined);
  assert.equal(findHinge('b:joinery:blum-110', knownItems(joinery))?.key, 'b:joinery:blum-110');
  assert.equal(findHinge('b:joinery:blum-110', knownItems(shop)), undefined);
});

test('a source resolves only when the whole profile does, and names every problem', () => {
  assert.throws(() => catalogFromSource({
    business: 'test-shop', profile: completeProfile({ studio: { name: '<test>' }, parameters: { plinthHeight: { max: 99 } } }),
  }), /studio\.name:.*parameters\.plinthHeight\.max:/);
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
