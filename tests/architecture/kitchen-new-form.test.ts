// C2: what copies, resets and counts kitchen units follows the new form. A fridge's door hinged right is its opening's
// (fronts.leaves, kitchen/fitting-fronts.ts) and a wall cupboard's moved shelf is its Shelves fitting's (`shelves`,
// kitchen/cupboard-shelves.ts): Duplicate and pull-to-array keep both, Reset returns the unit to its factory fronts and
// shelves, and the Storage panel counts the doors it counted before.
import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/application/projects/editor-model';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { kitchenStorage } from '../../src/domain/kitchen/kitchen-storage';
import { fittingHingeSide, setFittingHinge } from '../../src/domain/kitchen/fitting-fronts';
import { itemShelfHeights } from '../../src/domain/kitchen/cupboard-shelves';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { cabinetDoorLeaves } from '../../src/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';

const platform = catalogPort(platformCatalog());
const state = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false }) as EditorState;

/** A fridge housing hinged right and a wall cupboard with one shelf moved 5 cm up from where it would be. */
function units() {
  const fridge = state(createKitchenDesign('tall', 'fridge'));
  setFittingHinge(fridge, 0, 0, 'right');
  const wall = state(createKitchenDesign('upper'));
  const placed = itemShelfHeights(wall.secs[0]![0]!, 0, 0, wall.secs[0]![0]!.h);
  wall.secs[0]![0] = { ...wall.secs[0]![0]!, shelves: [placed[0]! + 5] };
  return { fridge, wall, shelves: [placed[0]! + 5] };
}
function fixture(design: EditorState) {
  const scene: EditorScene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Unit 1', x: 0, y: 0, z: 0, angle: 0, state: design }] };
  const model = createEditorModel(platform, scene);
  return { model, commands: createSceneCommands(() => model.scene, { catalog: platform }) };
}
const hinges = (d: EditorDesign) => piecefronts(d).fronts.filter(f => f.label).map(f => f.hinge);

test('Duplicate keeps a fridge\'s door hinged right and a moved shelf', () => {
  for (const [design, check] of [
    [units().fridge, (d: EditorDesign) => assert.deepEqual(hinges(d), ['right', 'right'])],
    [units().wall, (d: EditorDesign) => assert.deepEqual(d.secs[0]![0]!.shelves, units().shelves)],
  ] as const) {
    const f = fixture(design), copy = f.commands.duplicateKitchenUnit(1);
    assert.ok(copy, 'a copy stands');
    check(copy!.state);
    assert.equal(fittingHingeSide(copy!.state, 0, 0), fittingHingeSide(design, 0, 0));
  }
});

test('pull-to-array copies keep them too', () => {
  for (const design of [units().fridge, units().wall]) {
    const f = fixture(design);
    assert.equal(f.commands.arrayKitchenUnit(2, 1), 2);
    for (const copy of f.model.scene.wardrobes.slice(1)) {
      assert.deepEqual(copy.state.fronts?.leaves, design.fronts?.leaves);
      assert.deepEqual(copy.state.secs[0]![0]!.shelves, design.secs[0]![0]!.shelves);
    }
  }
});

test('Reset returns a unit to its factory fronts and shelves: no hinge side left on an opening, the shelves where they are placed', () => {
  const { fridge, wall } = units();
  const f = fixture(fridge);
  assert.ok(f.commands.resetCabinet());
  const reset = f.model.scene.wardrobes[0]!.state;
  // As develop reset it (97cd79a): a plain tall cabinet, its door hinged left.
  assert.deepEqual(Object.keys(reset.fronts?.leaves ?? {}), [], 'no setting of the fridge\'s opening is left');
  assert.deepEqual(cabinetDoorLeaves(reset, sectionWidths(reset)).map(l => l.hinge), ['left']);
  const g = fixture(wall);
  assert.ok(g.commands.resetCabinet());
  assert.equal(g.model.scene.wardrobes[0]!.state.secs[0]![0]!.shelves, undefined);
});

test('the Storage panel counts the doors it did: a unit door each, a flap, not a fridge\'s door, a corner\'s or a cover', () => {
  const at = (id: number, design: EditorDesign, x: number, y = 0, z = 0) => ({ id, name: 'U', x, y, z, angle: 0, state: state(design) });
  const kitchen = [at(1, createKitchenDesign('base'), 0), at(2, createKitchenDesign('tall', 'fridge'), 60), at(3, createKitchenDesign('upper', 'lift'), 0, 142, -11.5),
    at(4, createKitchenDesign('base', 'dishwasher'), 120), at(5, createKitchenDesign('base', 'corner'), 200)];
  // Before C2 (develop at 97cd79a): one door on the base cabinet and the lift-up flap's front.
  assert.equal(kitchenStorage(kitchen, kitchen[0]!).doors, 2);
});
