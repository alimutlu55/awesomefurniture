import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createProject } from '../../src/domain/project/project';
import { projectToScene, sceneToProject, startingScene } from '../../src/application/projects/editor-mapper';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/domain/wardrobe/door-layout';
import { isLegacyKitchenUnit, migrateKitchenDoors } from '../../src/domain/kitchen/kitchen-migration';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { ProjectDocument } from '../../src/domain/project/project';
import type { KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { fullHeightFridgeHousing } from '../../src/domain/kitchen/kitchen-fronts';
import { holdsShelves } from '../../src/domain/kitchen/cupboard-shelves';
import { isKitchen } from '../../src/domain/furniture/furniture-module';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { cornerCabinetWidths } from '../../src/domain/kitchen/corner-widths';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { makePlacedPiece } from '../../src/domain/make/make-parts';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { parseProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { parameterDesigns } from '../fixtures/parameter-designs';
import { goldenWardrobes } from './rule-fixtures';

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
  const opened = projectToScene(parseProject(sceneToProject(createProject('k', 'Kitchen'), scene), platformKnownItems()))!;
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

// C2: the migration runs where a saved project is read (project-codec.ts parseProject, project-migrations.ts), and a
// kitchen saved before it opens with its Shelves' shelves written where they were. Not one board, hole, fitting or step
// changes: every kitchen preset, every kitchen design in the fixtures, a two-bay unit and a corner unit with its
// installation strip are built from the form saved before and from the form opened after, and compared whole.
const known = platformKnownItems();
type Placed = { design: EditorDesign; x?: number; z?: number; angle?: number };
function sceneOf(placed: readonly Placed[]): EditorScene {
  const scene = startingScene();
  scene.wardrobes = placed.map((p, n) => ({ id: n + 1, name: 'K' + (n + 1), x: p.x ?? n * 130, y: 0, z: p.z ?? 0, angle: p.angle ?? 0,
    state: { ...p.design, sel: 0, item: -1, divider: -1, space: null, open: false } as EditorState }));
  scene.activeWardrobe = 1; scene.nextWardrobeId = placed.length + 1;
  return scene as EditorScene;
}
/** A scene as it was saved before C2: no Shelves fitting writes its shelves. */
function savedBeforeC2(scene: EditorScene): ProjectDocument {
  const doc = sceneToProject(createProject('k', 'Kitchen'), scene);
  return { ...doc, wardrobes: doc.wardrobes.map(w => ({ ...w, sections: w.sections.map(s => ({ ...s, items: s.items.map(it => {
    if (!it.editorItem) return it;
    const { shelves: _shelves, ...editorItem } = it.editorItem;
    return { ...it, editorItem };
  }) })) })) };
}
/** What the editor opened before C2: the saved scene, its legacy units given doors (as editor-mapper.ts did then). */
function openedBeforeC2(doc: ProjectDocument): EditorScene {
  const scene = projectToScene(structuredClone(doc))!;
  for (const w of scene.wardrobes) w.state = migrateKitchenDoors(w.state);
  return scene;
}
function built(scene: EditorScene) {
  const pieces = placePieces({ pieces: scene.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state })) });
  // Everything Make sets out, but the design it was given (the saved form drops an empty `fronts.leaves`).
  const make = pieces.map(p => {
    const m = makePlacedPiece(p, pieces);
    if (!m) return null;
    const { piece: _piece, ...rest } = m;
    return rest;
  });
  return { make, hardware: hardwareList(pieces) };
}
const twoBay = (() => {
  const d = createKitchenDesign('base');
  return { ...d, w: 120, n: 2, secs: d.secs.map((s, i) => i === 1 ? structuredClone(d.secs[0]!) : s) } as EditorDesign;
})();
const presetCases = KITCHEN_PRESETS.filter(p => ['base', 'upper', 'tall'].includes(p.unit))
  .map(p => [`preset ${p.key}`, [{ design: createKitchenDesign(p.unit as KitchenUnitKey, p.key) }]] as [string, Placed[]]);
const fixtureCases = Object.entries(parameterDesigns()).filter(([, d]) => isKitchen(d)).map(([name, design]) => [`fixture ${name}`, [{ design }]] as [string, Placed[]]);
const cases: [string, Placed[]][] = [
  ...presetCases, ...fixtureCases,
  ['a two-bay unit', [{ design: twoBay }]],
  ['a corner unit with its installation strip', [{ design: { ...createKitchenDesign('base', 'corner'), w: 117.9 }, x: 0 },
    { design: createKitchenDesign('base'), x: 29.95, z: 59, angle: 270 }]],
];
test('the cases include a full-height fridge housing, a split fridge, a two-bay unit and a corner with its strip', () => {
  const designs = cases.flatMap(([, placed]) => placed.map(p => p.design));
  assert.ok(designs.some(fullHeightFridgeHousing), 'full-height fridge housing');
  assert.ok(designs.some(d => piecefronts(d).fronts.filter(f => f.label && f.item).length === 2 && d.secs[0]?.[0]?.k === 'fridge'), 'a split fridge');
  const corner = cases.find(([name]) => name === 'a corner unit with its installation strip')![1];
  const [unit, ret] = corner.map((p, n) => ({ id: n + 1, x: p.x!, y: 0, z: p.z ?? 0, angle: p.angle ?? 0, state: p.design }));
  assert.ok(cornerCabinetWidths(unit!, [ret!]).some(s => s.strip), 'the corner has its installation strip');
});
for (const [name, placed] of cases) test(`${name}: built the same before and after migration; saved in the new form, then unchanged`, () => {
  const before = savedBeforeC2(sceneOf(placed)), migrated = parseProject(structuredClone(before), known);
  assert.deepEqual(built(projectToScene(migrated)!), built(openedBeforeC2(before)), 'boards, holes, fittings, steps and the hardware list');
  for (const w of migrated.wardrobes) for (const s of w.sections) for (const it of s.items)
    if (holdsShelves(it.kind)) assert.ok(it.editorItem?.shelves, `${name}: a Shelves fitting saves its shelves`);
  assert.deepEqual(parseProject(migrated, known), migrated, 'opened again: nothing to migrate');
  const resaved = sceneToProject(createProject('k', 'Kitchen'), projectToScene(migrated)!);
  assert.deepEqual(parseProject(resaved, known), parseProject(sceneToProject(createProject('k', 'Kitchen'), projectToScene(parseProject(resaved, known))!), known), 'saved and opened again: the same');
  assert.deepEqual(JSON.parse(serializeProject(migrated, known)), migrated);
});

test('a shelf saved away from where it would be placed stays there, and the cutting list follows it', () => {
  const doc = parseProject(savedBeforeC2(sceneOf([{ design: createKitchenDesign('upper') }])), known);
  const item = doc.wardrobes[0]!.sections[0]!.items[0]!;
  assert.equal(item.kind, 'cupboard');
  const placedAt = item.editorItem!.shelves!;
  assert.ok(placedAt.length > 0);
  const moved = structuredClone(doc);
  moved.wardrobes[0]!.sections[0]!.items[0]!.editorItem!.shelves = [placedAt[0]! + 5];
  const shelvesOf = (d: ProjectDocument) => built(projectToScene(parseProject(d, known))!).make[0]!.boards.filter(b => b.note === 'adjustable').map(b => (b.y0 + b.y1) / 2);
  const was = shelvesOf(doc), now = shelvesOf(moved);
  assert.equal(now.length, 1, 'one shelf, as saved');
  assert.ok(Math.abs(now[0]! - (was[0]! + 5)) < 1e-6, 'five centimetres higher');
  const kept = projectToScene(parseProject(moved, known))!.wardrobes[0]!.state.secs[0]![0]!.shelves;
  assert.deepEqual(kept, [placedAt[0]! + 5], 'kept when opened');
});

test('a wardrobe project is saved and read exactly as before; an unknown version is still refused', () => {
  const doc = sceneToProject(createProject('w', 'Wardrobe'), sceneOf(goldenWardrobes().map(([, design]) => ({ design }))));
  assert.ok(!JSON.stringify(doc).includes('"shelves"'), 'no wardrobe fitting writes shelves');
  assert.equal(parseProject(doc, known) === doc, false);
  assert.deepEqual(parseProject(doc, known), parseProject(structuredClone(doc), known));
  assert.deepEqual(parseProject(doc, known), JSON.parse(JSON.stringify(parseProject(doc, known))));
  assert.throws(() => parseProject({ ...doc, schemaVersion: 2 }, known));
});
