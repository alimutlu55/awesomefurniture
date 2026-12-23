import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fieldChoices } from '../../src/catalogue/domain/construction/field-choices';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/** B76 with joinery installed (own file: it installs a catalog for the whole process): the fields offer joinery's ranges. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);
const { limits } = studioContext(testCatalog);
const ends = (key: string, design: Parameters<typeof limits.limitFor>[2]) => {
  const choices = fieldChoices(limits.limitFor(testStudio, key, design), 0);
  assert.equal(choices.kind, 'range', key);
  return choices.kind === 'range' ? [choices.min, choices.max] : [];
};

test('joinery · a base unit\'s plinth field runs 10–16 cm and its front thickness 1.8–2.6 cm', () => {
  const base = createKitchenDesign(testStudio, 'base');
  assert.deepEqual(ends('plinthHeight', base), [10, 16]);
  assert.deepEqual(ends('frontThickness', base), [1.8, 2.6]);
});

test('joinery · a wardrobe\'s carcass field runs 19–22 mm', () => {
  assert.deepEqual(ends('carcassThickness', createInitialDesign()), [19, 22]);
});
