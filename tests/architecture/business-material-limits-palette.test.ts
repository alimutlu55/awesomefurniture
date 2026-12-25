import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { parameterLimits, type ParameterLimits } from '../../src/catalogue/domain/parameter-limits-port';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { completeProfile } from '../helpers/complete-profile';
import { worked } from '../helpers/worked';

/**
 * B77 with a business whose fronts are 2.0–2.2 cm (own file: it installs a catalog for the whole process), cut from its
 * own 22 mm oak. The palette's front is an 18 mm board: on stock-backed fronts the palette cuts them at 1.8 cm (D4), so
 * under the platform's limits it is taken at 1.8 cm, and under the business's it is refused whole. The platform offers
 * no 22 mm front, so the piece is the business's and only the limits differ.
 */
const profile = completeProfile({
  studio: { name: 'Narrow Fronts' },
  parameters: { frontThickness: { min: 2.0, max: 2.2, defaults: { wardrobe: 2.2, kitchen: 2.2 } } },
  collections: { materials: {
    own: [{
      id: 'oak-22', name: 'Narrow Oak 22mm', code: 'NF-OAK', supplier: 'Narrow Fronts', surface: 'Oiled', category: 'natural_veneer',
      construction: 'plywood', zones: ['fronts'], edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm matching lipping',
      grain: 'vertical', colour: '#b38b5d', description: 'Oiled oak veneered plywood', thicknessMm: 22,
    }],
    allow: ['egger-f416-st10', 'egger-f416-st10-backing-6', 'egger-h3157-st12', 'egger-h3157-st12-backing-6', 'egger-u705-st9', 'egger-u705-st9-backing-6'],
    defaults: { fronts: { wardrobe: 'b:narrow:oak-22', kitchen: 'b:narrow:oak-22' }, carcass: { wardrobe: 'egger-f416-st10', kitchen: 'egger-f416-st10' } },
  } },
});
const testCatalog = catalogFromSource({ business: 'narrow', profile: profile as never });
const testStudio = studioContext(testCatalog);
const catalog = studioContext(testCatalog);

const palette = (limits: ParameterLimits) => {
  const state = { ...createEditorState(testStudio), doors: 'hinged' } as EditorDesign, said: string[] = [];
  assert.ok(state.construction?.stockBacked?.includes('front'), 'the fronts are cut from the 22 mm oak');
  assert.equal(state.frontThickness, 2.2);
  const before = JSON.stringify(state);
  const taken = createDesignCommands(testStudio, worked(() => state), { report: message => { said.push(message); } }, { fittings: undefined, items: catalog, limits })
    .applyDesignerPalette('light-oak-angora');
  return { state, said, taken, before };
};

test('material limits · palette: on 22 mm stock-backed fronts the palette\'s 18 mm front cuts them at 1.8 cm', () => {
  const { state, said, taken } = palette(parameterLimits(platformCatalog()));
  assert.equal(taken, true, said.at(-1));
  assert.equal(state.materials?.frontDecorId, 'egger-h3157-st12');
  assert.equal(getDecor(testStudio, state.materials!.frontDecorId).thicknessMm, 18);
  assert.equal(state.frontThickness, 1.8, 'the thickness follows the stock');
  assert.ok(state.construction?.stockBacked?.includes('front'));
});

test('material limits · palette: under fronts 2.0–2.2 cm the same palette is refused whole, with the studio\'s message', () => {
  const { state, said, taken, before } = palette(catalog.limits);
  assert.equal(taken, false);
  assert.deepEqual(said, ['Narrow Fronts: Front thickness is 2–2.2 cm here.']);
  assert.equal(JSON.stringify(state), before, 'nothing changes');
});
