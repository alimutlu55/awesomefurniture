import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import { closedKitchen } from '../helpers/closed-kitchen';
import { createProject } from '../../src/design/domain/project/project';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { isLegacyKitchenUnit, migrateKitchenDoors } from '../../src/furniture/domain/kitchen/kitchen-migration';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { type EditorScene, type EditorState, startingScene } from '../../src/editing/application/projects/editor-scene';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { ProjectDocument } from '../../src/design/domain/project/project';
import { fullHeightFridgeHousing } from '../../src/furniture/domain/kitchen/kitchen-fronts';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { cornerCabinetWidths } from '../../src/furniture/domain/kitchen/corner-widths';
import { cornerFaceWidths } from '../../src/furniture/domain/boards/corner-widths';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { clearFittingHinges, fittingFrontSpaces, fittingHingeSide, hangsItsFront, migrateFittingFronts, setFittingHinge } from '../../src/furniture/domain/kitchen/fitting-fronts';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { goldenWardrobes } from './rule-fixtures';
import { kitchenCases, type Placed } from './kitchen-cases';

/** A unit as kitchens were saved before they hung doors: no doors, its items as they are. */
const legacy = (design: EditorDesign): EditorDesign => {
  const { fronts: _fronts, ...rest } = design;
  return { ...rest, doors: 'none' };
};
const leavesOf = (d: EditorDesign) => cabinetDoorLeaves(known, d, sectionWidths(known, d));

/** A saved kitchen: a sink unit hinged right, a drawer unit and an empty base unit, as saved before. */
function savedKitchen() {
  const base = createKitchenDesign(known, 'base');
  const sink = legacy({ ...base, secs: [[{ k: 'sink', h: kitchenInside(base.h, 'base'), hinge: 'right' }], [], [], [], [], []] });
  const drawers = legacy(createKitchenDesign(known, 'base', 'drawers'));
  const empty = legacy({ ...createKitchenDesign(known, 'base'), secs: [[], [], [], [], [], []] });
  const scene = startingScene();
  scene.wardrobes = [sink, drawers, empty].map((design, n) => ({ id: n + 1, name: 'K' + (n + 1), x: n * 60, y: 0, z: 0, angle: 0,
    state: { ...design, sel: 0, item: -1, divider: -1, space: null, open: false } as EditorState }));
  scene.activeWardrobe = 1; scene.nextWardrobeId = 4;
  return { scene: scene as EditorScene, designs: [sink, drawers, empty] };
}

test('a saved kitchen opens as it looked: the sink behind its door hinged right, the drawers and the empty unit as they were', () => {
  const { scene, designs } = savedKitchen();
  assert.ok(designs.every(isLegacyKitchenUnit));
  const opened = createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(createProjectCodec({ studioCtx: platformStudio() }).parseProject(createEditorMapper({ studioCtx: PLATFORM_STUDIO }).sceneToProject(createProject('k', 'Kitchen'), scene)))!;
  const [sink, drawers, empty] = opened.wardrobes.map(w => w.state);
  const [leaf, more] = leavesOf(sink!);
  assert.ok(leaf && !more, 'one door');
  assert.equal(leaf.hinge, 'right', 'hinged as its sink was');
  assert.equal(sink!.secs[0]![0]!.k, 'sink', 'its sink stays');
  assert.equal(sink!.secs[0]![0]!.hinge, undefined, 'the hinge side moved to the door');
  assert.deepEqual(drawers!.secs, designs[1]!.secs, 'the drawers unchanged');
  assert.equal(leavesOf(drawers!).length, 0);
  assert.equal(empty!.doors, 'none', 'the empty unit stays open');
  assert.equal(leavesOf(empty!).length, 0);
  // Saved and opened again: the same; the migration a second time changes nothing.
  const again = createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(createEditorMapper({ studioCtx: PLATFORM_STUDIO }).sceneToProject(createProject('k', 'Kitchen'), opened))!;
  assert.deepEqual(again.wardrobes.map(w => w.state), opened.wardrobes.map(w => w.state));
  for (const w of opened.wardrobes) assert.equal(migrateKitchenDoors(known, w.state), w.state, 'a no-op');
});

test('an appliance keeps its own front: an oven tower saved before doors is given none, its empty rooms stay open', () => {
  const tower = legacy(createKitchenDesign(known, 'tall', 'oven-tower'));
  assert.ok(isLegacyKitchenUnit(tower));
  assert.equal(migrateKitchenDoors(known, tower), tower, 'nothing to close');
  assert.equal(cabinetDoors(known, tower, sectionWidths(known, tower)).filter(d => d.of > 0).length, 0, 'no door');
  assert.deepEqual(piecefronts(known, tower).fronts.flatMap(f => f.item ? [tower.secs[f.item[0]]![f.item[1]]!.k] : []), ['drawer', 'drawer', 'oven', 'microwave'], 'the pan drawers, the oven and the microwave keep their own fronts');
});

// C2: the migration runs where a saved project is read (project-codec.ts parseProject, project-migrations.ts). A kitchen
// saved before C2 is read in the new form: its Shelves' shelves written, its fittings' hung fronts (a fridge's door, a
// flap, a blind corner's front, a cover) in the fronts model with their type and hinge side. Not one board, hole,
// fitting, step, hardware line or front changes: every case (kitchen-cases.ts, and the golden wardrobes) is built as the
// editor opens it, both from the form saved before C2 and from a piece saved now, and compared with what develop built
// before C2 (tests/fixtures/c2-built-before.json, recorded there by the same dump).
const known = platformStudio();
const { parseProject, serializeProject } = createProjectCodec({ studioCtx: known });
const BEFORE = JSON.parse(readFileSync('tests/fixtures/c2-built-before.json', 'utf8')) as Record<string, string>;
function sceneOf(placed: readonly Placed[]): EditorScene {
  const scene = startingScene();
  scene.wardrobes = placed.map((p, n) => ({ id: n + 1, name: 'K' + (n + 1), x: p.x ?? n * 130, y: 0, z: p.z ?? 0, angle: p.angle ?? 0,
    state: { ...p.design, sel: 0, item: -1, divider: -1, space: null, open: false } as EditorState }));
  scene.activeWardrobe = 1; scene.nextWardrobeId = placed.length + 1;
  return scene as EditorScene;
}
/** A scene as it was saved before C2: no Shelves fitting writes its shelves, no opening a front type; a fridge's or a
 * corner's hinge side on its fitting. */
function savedBeforeC2(scene: EditorScene): ProjectDocument {
  const doc = createEditorMapper({ studioCtx: known }).sceneToProject(createProject('k', 'K'), scene);
  return { ...doc, wardrobes: doc.wardrobes.map(w => {
    const leaves = Object.fromEntries(Object.entries(w.fronts?.leaves ?? {}).map(([k, { type: _type, ...rest }]) => [k, rest] as const).filter(([, v]) => Object.keys(v).length));
    const { leaves: _was, ...fronts } = w.fronts ?? {};
    return { ...w, ...(w.fronts ? { fronts: { ...fronts, ...(Object.keys(leaves).length ? { leaves } : {}) } } : {}),
      sections: w.sections.map(s => ({ ...s, items: s.items.map(it => {
        if (!it.editorItem) return it;
        const { shelves: _shelves, ...editorItem } = it.editorItem;
        return { ...it, editorItem };
      }) })) };
  }) };
}
function built(scene: EditorScene) {
  const pieces = placePieces(known, { pieces: scene.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state })) });
  // Everything Make sets out, but the design it was given (the saved form drops an empty `fronts.leaves`); the fronts as
  // the drawings set them out, but their type (new in C2) and their key in the fronts model (new in C3).
  // `banding` (new with the factory per-edge model) is strictly additive on Board/MakePart alongside legacy `edges`, and so are
  // the names agents read: `cutFor`, what a board was cut for, and a front's `covered`, the part the row round the corner hides.
  const withoutBanding = (v: unknown): unknown => Array.isArray(v) ? v.map(withoutBanding)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'banding' && k !== 'cutFor').map(([k, val]) => [k, withoutBanding(val)])) : v;
  const make = pieces.map(p => {
    const m = makePlacedPiece(known, p, pieces);
    if (!m) return null;
    // `opens` (new with front mechanisms) is each front's motion as designed; `motions` keeps what actually moves.
    // `runner` (new with own drawer runners) is the product its drawers run on, looked up from the design.
    const { piece: _piece, opens: _opens, runner: _runner, ...rest } = m;
    return withoutBanding(rest);
  });
  const fronts = pieces.map(p => piecefronts(known, p.design, cornerFaceWidths(known, p, pieces)).fronts.map(({ type: _type, leaf: _leaf, covered: _covered, ...f }) => f));
  return { make, hardware: hardwareList(known, pieces), fronts };
}
const hash = (scene: EditorScene) => createHash('sha256').update(JSON.stringify(built(scene))).digest('hex');
const opened = (doc: ProjectDocument) => createEditorMapper({ studioCtx: known }).projectToScene(parseProject(structuredClone(doc)))!;
const cases: [string, Placed[]][] = [...kitchenCases(), ...goldenWardrobes().map(([name, design]) => [`golden ${name}`, [{ design }]] as [string, Placed[]])];
test('the cases include a full-height fridge housing, a split fridge, a flap, both corners and a corner with its strip', () => {
  const designs = cases.flatMap(([, placed]) => placed.map(p => p.design));
  assert.ok(designs.some(d => fullHeightFridgeHousing(known, d)), 'full-height fridge housing');
  assert.ok(designs.some(d => piecefronts(known, d).fronts.filter(f => f.label && f.item).length === 2 && d.secs[0]?.[0]?.k === 'fridge'), 'a split fridge');
  assert.ok(designs.some(d => d.secs[0]?.[0]?.k === 'flap'), 'a flap');
  assert.ok(designs.some(d => d.secs[0]?.[0]?.k === 'corner' && d.secs[0][0].ax === 'r') && designs.some(d => d.secs[0]?.[0]?.k === 'corner' && d.secs[0][0].ax !== 'r'), 'both corners');
  const corner = cases.find(([name]) => name === 'a corner unit with its installation strip')![1];
  const [unit, ret] = corner.map((p, n) => ({ id: n + 1, x: p.x!, y: 0, z: p.z ?? 0, angle: p.angle ?? 0, state: p.design }));
  assert.ok(cornerCabinetWidths(known, unit!, [ret!]).some(s => s.strip), 'the corner has its installation strip');
  assert.deepEqual(Object.keys(BEFORE).filter(k => !k.startsWith('_')), cases.map(([name]) => name), 'recorded for every case');
});
for (const [name, placed] of cases) test(`${name}: built as develop built it, from the form saved before C2 and from one saved now; saved again unchanged`, () => {
  const before = savedBeforeC2(sceneOf(placed)), migrated = parseProject(structuredClone(before));
  assert.equal(hash(opened(before)), BEFORE[name], 'saved before C2, opened now: boards, holes, fittings, steps, hardware list and fronts as develop built them');
  assert.equal(hash(opened(createEditorMapper({ studioCtx: known }).sceneToProject(createProject('k', 'K'), sceneOf(placed)))), BEFORE[name], 'saved now and opened: the same');
  for (const w of migrated.wardrobes) for (const s of w.sections) for (const it of s.items) {
    if (hangsItsFront(it.kind)) assert.equal(it.editorItem?.hinge, undefined, `${name}: a hung front's hinge side is not its fitting's`);
  }
  assert.deepEqual(parseProject(migrated), migrated, 'opened again: nothing to migrate');
  const resaved = createEditorMapper({ studioCtx: known }).sceneToProject(createProject('k', 'K'), createEditorMapper({ studioCtx: known }).projectToScene(migrated)!);
  assert.deepEqual(parseProject(resaved), parseProject(createEditorMapper({ studioCtx: known }).sceneToProject(createProject('k', 'K'), createEditorMapper({ studioCtx: known }).projectToScene(parseProject(resaved))!)), 'saved and opened again: the same');
  assert.deepEqual(JSON.parse(serializeProject(migrated)), migrated);
});

test('a fitting\'s hung front is in the fronts model: a fridge\'s doors, a flap, a corner\'s door and blind leaf, a cover, with their hinge side', () => {
  const doc = (n: string) => parseProject(savedBeforeC2(sceneOf(cases.find(([name]) => name === n)![1]))).wardrobes[0]!.fronts?.leaves;
  assert.deepEqual(doc('a split fridge hinged right'), { '0.0': { hinge: 'right', type: 'hinged' }, '0.1': { hinge: 'right', type: 'hinged' } });
  assert.deepEqual(doc('a flap'), { '0.0': { type: 'lift-up' } });
  assert.deepEqual(doc('a cover panel'), { '0.0': { type: 'fixed' } });
  assert.deepEqual(doc('a left corner'), { '0.0': { type: 'hinged' }, '0.0.1': { type: 'fixed' } });
  assert.deepEqual(doc('a right corner hinged right'), { '0.0': { hinge: 'right', type: 'hinged' }, '0.0.0': { type: 'fixed' } });
  // A unit's own doors keep their keys: the fitting's openings are numbered after them.
  const mixed: EditorDesign = { ...closedKitchen('upper', known), h: 110, secs: [[{ k: 'flap', h: 36.4, y: 70 }], [], [], [], [], []] };
  assert.equal(cabinetDoors(known, mixed, sectionWidths(known, mixed)).length, 1, 'a door on the room under the flap');
  const spaces = fittingFrontSpaces(known, mixed);
  assert.deepEqual(spaces.map(s => [s.bay, s.row]), [[0, cabinetDoors(known, mixed, sectionWidths(known, mixed)).length]]);
});

test('a hung front\'s settings move with the model: Hinge side writes the opening, a door hang for all clears it', () => {
  const corner = migrateFittingFronts(known, createKitchenDesign(known, 'base', 'corner'));
  const [space] = fittingFrontSpaces(known, corner);
  assert.ok(space && hangsItsFront('corner') && !hangsItsFront('dishwasher') && !hangsItsFront('oven') && !hangsItsFront('cutlery'));
  setFittingHinge(known, corner, 0, 0, 'right');
  assert.equal(corner.fronts!.leaves![leafKey(space.bay, space.row)]!.hinge, 'right');
  assert.equal(fittingHingeSide(known, corner, 0, 0), 'right');
  assert.equal(piecefronts(known, corner).fronts.find(f => f.opens === 'side')!.hinge, 'right', 'the drawings read it');
  assert.equal(corner.secs[0]![0]!.hinge, undefined, 'not on the fitting');
  clearFittingHinges(known, corner);
  assert.equal(corner.fronts!.leaves![leafKey(space.bay, space.row)]!.hinge, undefined);
});

test('a wardrobe project is saved and read exactly as before; an unknown version is still refused', () => {
  const doc = createEditorMapper({ studioCtx: known }).sceneToProject(createProject('w', 'Wardrobe'), sceneOf(goldenWardrobes().map(([, design]) => ({ design }))));
  assert.ok(!JSON.stringify(doc).includes('"shelves"'), 'no wardrobe fitting writes shelves');
  assert.equal(parseProject(doc) === doc, false);
  assert.deepEqual(parseProject(doc), parseProject(structuredClone(doc)));
  assert.deepEqual(parseProject(doc), JSON.parse(JSON.stringify(parseProject(doc))));
  assert.throws(() => parseProject({ ...doc, schemaVersion: 2 }));
});
