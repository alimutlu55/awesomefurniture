import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { PUBLIC_BUSINESS, platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { piecePreset } from '../../src/furniture/domain/piece-presets';
import { unitTypeOf } from '../../src/furniture/domain/kitchen/kitchen-unit-types';
import { findDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { findHinge } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { completeProfile } from '../helpers/complete-profile';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

const joineryProfile = () => deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));

/** B87: a lookup reads only the items it is given; nothing falls back to the platform or to another catalog. */
test('a lookup answers from the items it is passed: a business\'s own id is unknown to the platform\'s items', () => {
  const joinery = studioContext(catalogFromSource({ business: 'joinery', profile: joineryProfile(), assets: '/businesses/joinery/' }));
  assert.equal(findHinge(PLATFORM_STUDIO, 'b:joinery:blum-110'), undefined);
  assert.equal(findHinge(joinery, 'b:joinery:blum-110')?.key, 'b:joinery:blum-110');
  assert.equal(piecePreset(PLATFORM_STUDIO, 'b:joinery:oak-chest'), undefined);
  assert.ok(piecePreset(joinery, 'b:joinery:oak-chest'));
  assert.equal(findDecor(PLATFORM_STUDIO, 'b:joinery:oak'), undefined);
  assert.ok(findDecor(joinery, 'b:joinery:oak'));
  // A platform unit's own type and a platform preset are the registry's own entries.
  assert.equal(unitTypeOf(PLATFORM_STUDIO, { unit: 'base' }).id, 'base');
  assert.equal(piecePreset(PLATFORM_STUDIO, 'chest')?.id, 'chest');
});

test('catalogs from several sources live side by side in one runtime, each with its own items', () => {
  assert.equal(platformCatalog().business, PUBLIC_BUSINESS);
  assert.match(PUBLIC_BUSINESS, /^furnidraw$/);
  const joinery = catalogFromSource({ business: 'joinery', profile: joineryProfile(), assets: '/business-assets/' });
  const shop = catalogFromSource({ business: 'test-shop', profile: completeProfile({ studio: { name: 'Test shop', language: 'en' } }) });
  assert.equal(joinery.collections.get('hinges').get('b:joinery:blum-110')?.layer, 'own');
  assert.equal(shop.collections.get('hinges').get('b:joinery:blum-110'), undefined);
  assert.equal(findHinge(studioContext(joinery), 'b:joinery:blum-110')?.key, 'b:joinery:blum-110');
  assert.equal(findHinge(studioContext(shop), 'b:joinery:blum-110'), undefined);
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
