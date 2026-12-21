import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { createEditorState } from '../../src/application/projects/editor-state';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { completeProfile } from '../helpers/complete-profile';
const installedPort = () => catalogPort(testCatalog);

/** B77 with a listed limit (own file: it installs a catalog for the whole process): fronts 1.8 or 2.5 cm, with own front
 * materials in 18, 22 and 25 mm. Choosing the 22 mm one is refused; the 25 mm one is taken. */
const OAK = {
  name: 'Listed Oak', code: 'LO-OAK', supplier: 'Listed Joinery', surface: 'Oiled', category: 'natural_veneer', construction: 'plywood',
  zones: ['fronts'], edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm matching oak lipping', grain: 'vertical',
  colour: '#b38b5d', description: 'Oiled oak veneered plywood',
};
const profile = completeProfile({
  studio: { name: 'Listed Joinery' },
  parameters: { frontThickness: { values: [1.8, 2.5], defaults: { wardrobe: 1.8, kitchen: 1.8 } } },
  collections: { materials: {
    own: [
      { id: 'oak', ...OAK, thicknessMm: 18 },
      { id: 'oak-22', ...OAK, name: 'Listed Oak 22mm', thicknessMm: 22 },
      { id: 'oak-25', ...OAK, name: 'Listed Oak 25mm', thicknessMm: 25 },
    ],
    defaults: { fronts: { wardrobe: 'b:listed:oak', kitchen: 'b:listed:oak' } },
  } },
});
const testCatalog = catalogFromSource({ business: 'listed', profile: profile as never });
const testKnown = studioContext(testCatalog);
const catalog = catalogPort(testCatalog);

test('material limits · list: fronts 1.8 or 2.5 cm refuse a 22 mm front material and take a 25 mm one', () => {
  const state = { ...createEditorState(installedPort()), doors: 'hinged' } as EditorState, said: string[] = [];
  const commands = createDesignCommands(testKnown, () => state, { report: message => { said.push(message); } }, { fittings: undefined, items: catalog, limits: catalog.limits });
  assert.ok(state.construction?.stockBacked?.includes('front'));
  assert.equal(commands.setDecor('fronts', 'b:listed:oak-22'), false);
  assert.deepEqual(said, ['Listed Joinery: Front thickness is 1.8 or 2.5 cm here.']);
  assert.equal(state.frontThickness, 1.8);
  assert.equal(state.materials?.frontDecorId, 'b:listed:oak');
  assert.equal(commands.setDecor('fronts', 'b:listed:oak-25'), true, said.at(-1));
  assert.equal(state.frontThickness, 2.5);
  assert.equal(state.materials?.frontDecorId, 'b:listed:oak-25');
});
