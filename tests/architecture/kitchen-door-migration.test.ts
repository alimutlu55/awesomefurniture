import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createProject } from '../../src/domain/project/project';
import { projectToScene, sceneToProject, startingScene } from '../../src/application/projects/editor-mapper';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/domain/wardrobe/door-layout';
import { isLegacyKitchenUnit, migrateKitchenDoors } from '../../src/domain/kitchen/kitchen-door-migration';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

/** A unit as kitchens were saved before they hung doors: no doors, its items as they are. */
const legacy = (design: EditorDesign): EditorDesign => {
  const { fronts: _fronts, ...rest } = design;
  return { ...rest, doors: 'none' };
};
const leavesOf = (d: EditorDesign) => cabinetDoorLeaves(d, sectionWidths(d));

/** A saved kitchen: a cupboard hinged right, a drawer unit and an empty base unit, as saved before. */
function savedKitchen() {
  const cupboard = legacy(createKitchenDesign('base'));
  cupboard.secs[0]![0] = { ...cupboard.secs[0]![0]!, hinge: 'right' };
  const drawers = legacy(createKitchenDesign('base', 'drawers'));
  const empty = legacy({ ...createKitchenDesign('base'), secs: [[], [], [], [], [], []] });
  const scene = startingScene();
  scene.wardrobes = [cupboard, drawers, empty].map((design, n) => ({ id: n + 1, name: 'K' + (n + 1), x: n * 60, y: 0, z: 0, angle: 0,
    state: { ...design, sel: 0, item: -1, divider: -1, space: null, open: false } as EditorState }));
  scene.activeWardrobe = 1; scene.nextWardrobeId = 4;
  return { scene: scene as EditorScene, designs: [cupboard, drawers, empty] };
}

test('a saved kitchen opens as it looked: the cupboard behind its door hinged right, the drawers and the empty unit as they were', () => {
  const { scene, designs } = savedKitchen();
  assert.ok(designs.every(isLegacyKitchenUnit));
  const opened = projectToScene(sceneToProject(createProject('k', 'Kitchen'), scene))!;
  const [cupboard, drawers, empty] = opened.wardrobes.map(w => w.state);
  const [leaf, more] = leavesOf(cupboard!);
  assert.ok(leaf && !more, 'one door');
  assert.equal(leaf.hinge, 'right', 'hinged as its cupboard was');
  assert.equal(cupboard!.secs[0]![0]!.k, 'cupboard', 'its Shelves stay');
  assert.equal(cupboard!.secs[0]![0]!.hinge, undefined, 'the hinge side moved to the door');
  assert.deepEqual(drawers!.secs, designs[1]!.secs, 'the drawers unchanged');
  assert.equal(leavesOf(drawers!).length, 0);
  assert.equal(empty!.doors, 'none', 'the empty unit stays open');
  assert.equal(leavesOf(empty!).length, 0);
  // Saved and opened again: the same; the migration a second time changes nothing.
  const again = projectToScene(sceneToProject(createProject('k', 'Kitchen'), opened))!;
  assert.deepEqual(again.wardrobes.map(w => w.state), opened.wardrobes.map(w => w.state));
  for (const w of opened.wardrobes) assert.equal(migrateKitchenDoors(w.state), w.state, 'a no-op');
});

test('stacked cupboards with no board between them become one door; an appliance keeps its own front', () => {
  const tower = legacy(createKitchenDesign('tall', 'oven-tower')), migrated = migrateKitchenDoors(tower);
  assert.equal(cabinetDoors(migrated, sectionWidths(migrated)).filter(d => d.of > 0).length, 2, 'a door over each Shelves space');
  const stacked = legacy({ ...createKitchenDesign('tall'), secs: [[{ k: 'cupboard', h: 100, purpose: 'dishes' }, { k: 'cupboard', h: 103.4, purpose: 'dishes' }], [], [], [], [], []] });
  const doors = cabinetDoors(migrateKitchenDoors(stacked), sectionWidths(stacked)).filter(d => d.of > 0);
  assert.equal(doors.length, 1, 'one door over both');
});
