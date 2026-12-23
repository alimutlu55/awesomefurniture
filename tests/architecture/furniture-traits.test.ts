// What is fixed about each kind of furniture (furniture/furniture-traits.ts) answers as the kind's module does, so a low-level
// module asking the traits is told the same as one asking the module.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE, furnitureModule } from '../../src/furniture/domain/furniture';
import { FURNITURE_TRAITS, fittingsShowFronts, furnitureKind, furnitureTraits, isKitchen, standsInRuns, takesSlidingDoors } from '../../src/design/domain/furniture/furniture-traits';

/** Designs of every kind, of an older project with no product, and of products no module has (one is a name every object answers to). */
const DESIGNS = [{}, { product: undefined }, { product: 'wardrobe' }, { product: 'kitchen' }, { product: 'sofa' }, { product: 'constructor' }, { product: '__proto__' }] as unknown as Parameters<typeof furnitureTraits>[0][];

test('a piece of an unknown kind, or with no product, has the wardrobe’s traits, as furnitureModule answers', () => {
  for (const design of DESIGNS) assert.equal(furnitureTraits(design), FURNITURE_TRAITS[furnitureModule(design).key], JSON.stringify(design));
  assert.equal(furnitureTraits({}), FURNITURE_TRAITS.wardrobe);
  assert.equal(furnitureTraits(DESIGNS[5]!), FURNITURE_TRAITS.wardrobe);
});

test('the traits have exactly the kinds of FURNITURE, and every module has its own kind’s traits', () => {
  assert.deepEqual(Object.keys(FURNITURE_TRAITS), FURNITURE.map(module => module.key));
  for (const module of FURNITURE) {
    const traits = FURNITURE_TRAITS[module.key], keys = Object.keys(traits) as (keyof typeof traits)[];
    assert.deepEqual(Object.fromEntries(keys.map(key => [key, module[key]])), { ...traits }, module.key);
  }
});

test('the questions asked of a design answer from its kind’s traits', () => {
  for (const design of DESIGNS) {
    const module = furnitureModule(design);
    assert.equal(furnitureKind(design), design.product ?? 'wardrobe');
    assert.equal(isKitchen(design), design.product === 'kitchen');
    assert.equal(fittingsShowFronts(design), module.fittingFronts === 'overlay');
    assert.equal(standsInRuns(design), module.sharedPlinth);
    assert.equal(takesSlidingDoors(design), module.slidingDoors);
  }
});
