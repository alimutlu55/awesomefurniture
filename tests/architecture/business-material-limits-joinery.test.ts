import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { ownMaterialStock } from './own-material-stock';
import { worked } from '../helpers/worked';

/**
 * B77 under joinery (own file: it installs a catalog for the whole process): its carcass is 19–22 mm. With an offered
 * 30 mm carcass material, choosing it never leaves a stock-backed wardrobe's carcass at 30 mm. A 30 mm stock of the oak
 * keeps the carcass at the oak's 19 mm stock; a 30 mm board made in no other thickness is refused by the stock selection.
 */
const joinery = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const own = joinery.collections.materials.own as { id: string; name: string; code: string }[];
const oak = ownMaterialStock(own, 'oak');
const oak30 = { ...oak, id: 'oak-30', name: 'Atelier Oiled Oak 30mm', thicknessMm: 30, zones: ['carcass'] };
const beech30 = { ...oak, id: 'beech-30', name: 'Atelier Beech 30mm', code: 'ADB-BEE', thicknessMm: 30, zones: ['carcass'] };
const profile = deserializeBusinessProfile(JSON.stringify({
  ...joinery, collections: { ...joinery.collections, materials: { ...joinery.collections.materials, own: [...own, oak30, beech30] } },
}));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);
const catalog = studioContext(testCatalog);

const chooseCarcass = (id: string) => {
  const state = createEditorState(testStudio), said: string[] = [];
  const commands = createDesignCommands(testStudio, worked(() => state), { report: message => { said.push(message); } }, { fittings: undefined, items: catalog, limits: catalog.limits });
  assert.ok(state.construction?.stockBacked?.includes('carcass'), 'joinery stamps a stock-backed carcass');
  const before = wardrobePanelThickness(testStudio, state);
  const taken = commands.setDecor('carcass', id);
  return { state, said, before, taken, after: wardrobePanelThickness(testStudio, state) };
};

test('material limits · joinery: a 30 mm stock of the oak keeps the carcass at the oak\'s 19 mm', () => {
  const { state, said, before, taken, after } = chooseCarcass('b:joinery:oak-30');
  assert.equal(before, 1.9);
  assert.equal(taken, true, said.at(-1));
  assert.equal(after, 1.9, 'never 30 mm');
  assert.equal(state.materials?.carcassDecorId, 'b:joinery:oak-19');
});

test('material limits · joinery: a 30 mm board made in no 19 mm stock is refused by the stock selection', () => {
  const { state, said, before, taken, after } = chooseCarcass('b:joinery:beech-30');
  assert.equal(taken, false);
  assert.deepEqual(said, ['Atelier Beech 30mm is not offered in 19 mm for carcass']);
  assert.equal(before, 1.9);
  assert.equal(after, 1.9);
  assert.notEqual(state.materials?.carcassDecorId, 'b:joinery:beech-30');
});
