import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { studioContext } from '../../src/catalogue/domain/studio-context';

/** B51 with joinery installed: wardrobes start 240 × 240, base units 92 cm high with their contents laid out for it, a
 * corner unit 90 wide and wall units hang at 150 cm; presets keep their own sizes, a wall shelf its own 142 cm (own file:
 * it installs a catalog for the whole process). */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);

const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: testStudio }) };
};
const size = (design: EditorDesign) => [design.w, design.h, design.d];
const contents = (design: EditorDesign) => (design.secs[0] ?? []).map(item => `${item.k} ${item.h}`);

test('joinery · a new wardrobe starts 240 × 240 × 60 on its 12 cm plinth, with its limits stamped after', () => {
  const state = createEditorState(testStudio);
  assert.deepEqual(size(state), [240, 240, 60]);
  assert.equal(state.plinthHeight, 12);
  assert.deepEqual(state.construction?.sizeLimitsMm, { kind: 'wardrobe', w: { max: 3000 }, h: { max: 2600 } });
  const wardrobe = room().commands.addCabinet();
  assert.ok(wardrobe);
  assert.deepEqual(size(wardrobe.state), [240, 240, 60]);
});

test('joinery · base units start 92 cm high, their contents laid out for the 76.4 cm inside', () => {
  const { commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  assert.deepEqual(size(drawers.state), [60, 92, 58]);
  assert.equal(drawers.state.plinthHeight, 12);
  // The heights behind two equal pan drawer fronts and a shallower one over them (drawer-stacks.ts).
  assert.deepEqual(contents(drawers.state), ['drawer 28.2', 'drawer 29.9', 'drawer 18.3']);
  const oven = commands.addKitchenUnit('oven-under')!;
  assert.equal(oven.state.h, 92);
  assert.deepEqual(contents(oven.state), ['drawer 14.79', 'oven 60']);
  const dishwasher = commands.addKitchenUnit('dishwasher')!;
  assert.deepEqual(size(dishwasher.state).slice(0, 2), [60, 92]);
  assert.deepEqual(contents(dishwasher.state), ['dishwasher 76.4']);
  const base = commands.addKitchenUnit('base')!;
  assert.deepEqual(size(base.state), [60, 92, 58]);
  // A plain unit starts empty, ready for Add fitting.
  assert.deepEqual(contents(base.state), []);
  const corner = commands.addKitchenUnit('corner')!;
  assert.deepEqual(size(corner.state), [90, 92, 58]);
  assert.deepEqual(contents(corner.state), ['corner 76.4']);
});

test('joinery · wall units hang at 150 cm; a lift-up unit keeps its own size; tall units and shelves are as today', () => {
  const { commands } = room();
  commands.addKitchenUnit('base');
  const upper = commands.addKitchenUnit('upper')!;
  assert.deepEqual(size(upper.state), [60, 70, 35]);
  assert.equal(upper.y, 150);
  const lift = commands.addKitchenUnit('lift')!;
  assert.deepEqual(size(lift.state).slice(0, 2), [80, 40]);
  assert.equal(lift.y, 150);
  const tall = commands.addKitchenUnit('tall')!;
  assert.deepEqual(size(tall.state).slice(0, 2), [60, 219]);
  const shelf = commands.addKitchenUnit('shelf')!;
  assert.equal(shelf.y, 142);
});
