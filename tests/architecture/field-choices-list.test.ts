import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { fieldChoices } from '../../src/domain/construction/field-choices';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { completeProfile } from '../helpers/complete-profile';

/** B76 with a listed front thickness (own file: it installs a catalog for the whole process): 1.8 or 2.5 cm, with an own
 * 25 mm front material, as B69's list test (`business-parameter-limits-list.test.ts`). */
const OAK = {
  name: 'Listed Oak', code: 'LO-OAK', supplier: 'Listed Joinery', surface: 'Oiled', category: 'natural_veneer', construction: 'plywood',
  zones: ['fronts'], edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm matching oak lipping', grain: 'vertical',
  colour: '#b38b5d', description: 'Oiled oak veneered plywood',
};
const profile = completeProfile({
  studio: { name: 'Listed Joinery' },
  parameters: { frontThickness: { values: [1.8, 2.5], defaults: { wardrobe: 1.8, kitchen: 1.8 } } },
  collections: { materials: {
    own: [{ id: 'oak', ...OAK, thicknessMm: 18 }, { id: 'oak-25', ...OAK, name: 'Listed Oak 25mm', thicknessMm: 25 }],
    defaults: { fronts: { wardrobe: 'b:listed:oak', kitchen: 'b:listed:oak' } },
  } },
});
const testCatalog = catalogFromSource({ business: 'listed', profile: profile as never });
const testKnown = studioContext(testCatalog);
const { limits } = catalogPort(testCatalog);

test('list · a kitchen unit\'s front thickness field is two buttons, and a saved 2.0 cm shows as a third', () => {
  const base = createKitchenDesign(testKnown, 'base');
  assert.deepEqual(fieldChoices(limits.limitFor(testKnown, 'frontThickness', base), 1.8), { kind: 'list', values: [1.8, 2.5], title: '', disabled: false });
  assert.deepEqual(fieldChoices(limits.limitFor(testKnown, 'frontThickness', base), 2.0), { kind: 'list', values: [1.8, 2.0, 2.5], title: '', disabled: false });
});
