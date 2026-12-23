import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createProject } from '../../src/design/domain/project/project';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { doorSheets } from '../../src/build/domain/drawings/door-sheet';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { makePiece } from '../../src/build/domain/make-parts';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import type { EditorCabinet, EditorScene } from '../../src/editing/application/projects/editor-scene';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { hangOnBays } from '../../src/furniture/domain/wardrobe/bay-fronts';
import { cabinetDoorLeaves, doorSpaces } from '../../src/furniture/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { createBowlFronts } from '../../src/layout/application/projects/bowl-fronts';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createFittingRenderer } from '../../src/view-3d/presentation/fitting-renderer';
import { kitchenEditor } from '../helpers/kitchen-editor';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';

/**
 * A sink comes with a fixed front over its bowl (the owner, 2026-12-23), wherever the bowl would show: it is cut, screwed on,
 * drawn and saved as every front is, drawers and doors go under it, and it goes with the sink. A door that hides the bowl
 * already stays.
 */
type State = EditorCabinet['state'];
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
/** The fronts of a cabinet from the floor up: what each is called, and from where to where. */
const frontsOf = (state: State) => piecefronts(studioCtx, state).fronts.map(f => [f.name, r1(f.y0), r1(Math.min(f.y1, state.h))]).sort((a, b) => Number(a[1]) - Number(b[1]));
const falseFronts = (state: State) => piecefronts(studioCtx, state).fronts.filter(f => f.name === 'False front');
async function withSink(widths: readonly number[] = [90]) {
  const e = kitchenEditor(widths);
  await e.edit(() => e.commands.addKitchenUnit('sink-top'));
  assert.deepEqual([e.refused, e.pieces('sink-top').length], [[], 1]);
  const base = () => e.pieces('base')[0]!;
  return { ...e, base, drawer: () => e.edit(() => e.of(base).addMod('drawer')), doors: (doors: State['doors']) => e.edit(() => e.of(base).setDoors(doors)) };
}

test('a new sink closes the open cabinet under it with a fixed front past its bowl, whose line runs on beside a Drawer unit', async () => {
  const e = await withSink(), [front] = falseFronts(e.base().state), seam = frontsOf(kitchenEditor([90], 'drawers').pieces('base')[0]!.state).at(-1)!;
  assert.deepEqual([front!.opens, front!.type, front!.fixedTop, Math.abs(r1(front!.x0)), r1(front!.x1)], ['fixed', 'fixed', 0, 0, 90]);
  assert.ok(Math.abs(front!.y0 - (seam[1] as number)) < .2, `it starts at ${front!.y0}, the top drawer beside it at ${seam[1]}`);
  const placed = placePieces(studioCtx, drawingInputOf(e.model.scene)).find(piece => piece.id === e.base().id)!, bowl = placed.letIn!.find(body => body.name === "Sink's bowl")!;
  assert.ok(front!.y0 < bowl.y0, 'none of the bowl shows under it');
  assert.equal(doorSpaces(studioCtx, e.base().state, sectionWidths(studioCtx, e.base().state)).length, 1, 'the room under it is free still');
});

test('drawers go under it, and it goes down to them where no door has room between', async () => {
  const e = await withSink();
  await e.drawer();
  assert.deepEqual(frontsOf(e.base().state).map(([name]) => name), ['Drawer front', 'False front']);
  await e.drawer();
  const { state } = e.base(), [, , front] = frontsOf(state);
  assert.deepEqual([front![0], front![1], doorSpaces(studioCtx, state, sectionWidths(studioCtx, state))], ['False front', 65.8, []], 'nothing is left open');
  await e.drawer();
  assert.match(e.refused[0]!, /^drawer front opens only [\d.]+ of 370 mm: the sink's bowl is in its way$/);
  assert.equal(frontsOf(e.base().state).length, 3);
});

test('doors go under it, stay there when anything else is changed, and taking them off leaves it', async () => {
  const e = await withSink();
  await e.doors('hinged');
  const leaves = () => cabinetDoorLeaves(studioCtx, e.base().state, sectionWidths(studioCtx, e.base().state)).map(leaf => r1(leaf.y1));
  assert.deepEqual([leaves(), falseFronts(e.base().state).length], [[66.3, 66.3], 1]);
  await e.edit(() => e.commands.setCabinetSize('w', 100, true, e.base()));
  assert.deepEqual([e.refused, leaves(), falseFronts(e.base().state).map(front => r1(front.x1))], [[], [66.3, 66.3], [100]]);
  await e.doors('none');
  assert.deepEqual([leaves(), falseFronts(e.base().state).length], [[], 1]);
});

test('a door that closes the cabinet up to its top stays as it is; once it is taken off the bowl gets its front', async () => {
  const e = kitchenEditor([90]), base = () => e.pieces('base')[0]!;
  await e.edit(() => e.of(base).setDoors('hinged'));
  const was = structuredClone(base().state.fronts);
  await e.edit(() => e.commands.addKitchenUnit('sink-top'));
  assert.deepEqual([base().state.fronts, falseFronts(base().state)], [was, []]);
  await e.edit(() => e.of(base).setDoors('none'));
  assert.equal(falseFronts(base().state).length, 1);
});

test('doors hung before the sink came give way to it once drawers leave them too low for their hinges', async () => {
  const e = kitchenEditor([90]), base = () => e.pieces('base')[0]!;
  await e.edit(() => e.of(base).setDoors('hinged'));
  await e.edit(() => e.commands.addKitchenUnit('sink-top'));
  for (let k = 0; k < 2; k++) await e.edit(() => e.of(base).addMod('drawer'));
  assert.deepEqual(frontsOf(base().state).map(([name]) => name), ['Drawer front', 'Drawer front', 'False front']);
  // A fixed panel someone put there themselves needs no hinges: it stays.
  const own = structuredClone(e.model.scene), { state } = own.wardrobes[0]!;
  Object.assign(state, { doors: 'hinged', fronts: { leaves: { '0.0': { type: 'fixed' } } } });
  createBowlFronts({ studioCtx }).followBowls(own);
  assert.deepEqual(frontsOf(state).map(([name]) => name), ['Drawer front', 'Drawer front', 'Fixed panel']);
});

test('a shelf put in the cabinet changes nothing on it: one front of the same size, the door under it as it was', async () => {
  for (const doors of ['none', 'hinged'] as const) {
    const e = await withSink([60]);
    await e.doors(doors);
    const was = frontsOf(e.base().state);
    await e.edit(() => e.of(e.base).addShelfBoard());
    assert.deepEqual([e.refused, e.base().state.dividers.length, frontsOf(e.base().state)], [[], 1, was], doors);
    for (const y of [57, 59, 61]) {
      await e.edit(() => e.of(e.base).moveDividerTo(0, y));
      assert.deepEqual([falseFronts(e.base().state).length, r1(falseFronts(e.base().state)[0]!.y0)], [1, 66.4], `${doors}, the shelf at ${y}`);
    }
  }
});

test('it goes with the sink: to the cabinet it is moved over, and away when it is taken out, the doors under it whole again', async () => {
  const e = await withSink([90, 60, 90]), sink = () => e.pieces('sink-top')[0]!, last = () => e.pieces('base')[2]!, fronted = () => e.pieces('base').map(piece => falseFronts(piece.state).length);
  await e.edit(() => e.of(last).setDoors('hinged'));
  assert.deepEqual(fronted(), [0, 0, 1]);
  await e.edit(() => e.commands.commitCabinetMove(sink(), { x: e.base().x, z: sink().z, angle: 0 }));
  assert.deepEqual([e.refused, fronted()], [[], [1, 0, 0]]);
  assert.deepEqual(frontsOf(last().state), [['Door', 8.2, 86], ['Door', 8.2, 86]]);
  await e.edit(() => e.commands.removeCabinet(sink().id));
  assert.deepEqual(fronted(), [0, 0, 0]);
  e.undo();
  assert.deepEqual(fronted(), [1, 0, 0], 'one undo brings both back');
});

test('a hob brings none: nothing of it shows', async () => {
  const e = kitchenEditor([90]);
  await e.edit(() => e.commands.addKitchenUnit('hob-top'));
  assert.deepEqual([e.pieces('hob-top').length, falseFronts(e.pieces('base')[0]!.state)], [1, []]);
});

test('it is cut and set out as the drawer fronts under it are, screwed on, and nothing in Design check stops the kitchen for it', async () => {
  for (const [overlay, doors] of [['full', 'none'], ['inset', 'none'], ['full', 'glass']] as const) {
    const e = await withSink();
    await e.drawer(); await e.doors(doors);
    await e.edit(() => e.of(e.base).setFrontOverlay(overlay));
    const { state } = e.base(), boards = cabinetBoards(studioCtx, state), board = boards.find(b => b.name === 'False front')!, drawer = boards.find(b => b.name === 'Drawer front')!;
    assert.deepEqual([board.role, r2(board.y0), r2(board.y1)], ['fixed-front', 66.55, 85.85], overlay);
    assert.deepEqual([board.stock, board.cut.thickness, board.decorId, board.x0, board.x1], [drawer.stock, drawer.cut.thickness, drawer.decorId, drawer.x0, drawer.x1], overlay);
    const screws = (scene: EditorScene) => hardwareList(studioCtx, placePieces(studioCtx, drawingInputOf(scene))).flatMap(table => table.rows).filter(row => row[0] === 'Screw').reduce((sum, row) => sum + Number(row[2]), 0);
    const bare = structuredClone(e.model.scene);
    delete (bare.wardrobes[0]!.state.fronts as { fixedTop?: unknown }).fixedTop;
    assert.equal(screws(e.model.scene) - screws(bare), 8, overlay + ': it is screwed on');
    assert.deepEqual(evaluate(studioCtx, buildModel(studioCtx, drawingInputOf(e.model.scene))).findings.filter(found => found.severity === 'blocking').map(found => found.title), [], overlay);
  }
});

test('the workshop papers screw it on: they hang it on no hinges and make no door sheet of it', async () => {
  const e = await withSink(), input = drawingInputOf(e.model.scene), pieces = placePieces(studioCtx, input), made = makePiece(studioCtx, input, e.base().id)!;
  assert.deepEqual(doorSheets(studioCtx, input, pieces), []);
  const said = assemblyPlan(made).steps.flatMap(step => step.places).filter(place => place.text.includes('False front')).map(place => place.text);
  assert.deepEqual(said.map(text => text.replace(/part \d+/, 'part')), ['Offer up part False front to its place and hold it there while it is fixed.']);
});

test('the 3D view draws it as the drawer fronts are, in the fronts\' material', async () => {
  const e = await withSink(), { state } = e.base(), group = new THREE.Group(), board = cabinetBoards(studioCtx, state).find(b => b.name === 'False front')!;
  await e.doors('glass');
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options }), materials = createCabinetMaterials(studioCtx, { M }, state);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  createFittingRenderer({ studioCtx, resources: { M, wood: () => M('#d9c8b0'), shade: c => c }, mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box, geometry: createWardrobeGeometry(studioCtx, () => state), group, getRenderDesign: () => state, garment: () => {} });
  const [front, ...more] = group.children as THREE.Mesh[], size = new THREE.Box3().setFromObject(front!);
  assert.deepEqual([more.length, front!.material === materials.front], [0, true]);
  assert.deepEqual([size.min.x, size.max.x, size.min.y, size.max.y].map(r2), [board.x0 - state.w / 2, board.x1 - state.w / 2, board.y0, board.y1].map(r2));
});

test('it is saved with the design and is there when it is opened again', async () => {
  const e = await withSink(), mapper = createEditorMapper({ studioCtx }), codec = createProjectCodec({ studioCtx });
  await e.drawer();
  const saved = codec.serializeProject(mapper.sceneToProject(createProject('t', 'Design'), e.model.scene)), opened = mapper.projectToScene(codec.deserializeProject(saved))!;
  assert.deepEqual(frontsOf(opened.wardrobes[0]!.state), frontsOf(e.base().state));
});

test('it keeps to its bay when the bays are numbered anew', () => {
  const [{ state }] = kitchenEditor([120]).pieces('base') as [EditorCabinet], bays = (n: number, fixedTop?: Record<string, number>): State => ({ ...structuredClone(state), n, ...(fixedTop ? { fronts: { fixedTop } } : {}) });
  const kept = (before: State, n: number, change: Parameters<typeof hangOnBays>[3]) => { const after = bays(n); hangOnBays(studioCtx, before, after, change); return after.fronts?.fixedTop; };
  assert.deepEqual(kept(bays(2, { 1: 19.6 }), 3, { split: 0 }), { 2: 19.6 });
  assert.deepEqual(kept(bays(2, { 0: 19.6 }), 3, { split: 0 }), { 0: 19.6, 1: 19.6 });
  assert.deepEqual(kept(bays(3, { 2: 19.6 }), 2, { joined: 0 }), { 1: 19.6 });
  assert.deepEqual(kept(bays(3, { 1: 19.6 }), 2, { joined: 0 }), { 0: 19.6 });
  assert.equal(kept(bays(2), 3, { split: 0 }), undefined);
});

const { parseDesignSpec } = createDesignSpecCodec({ studioCtx }), offer = createSpecOffer(studioCtx);
const built = (kitchen: readonly object[], opening = false): EditorScene => {
  const result = buildFromSpec(parseDesignSpec({ specVersion: 1, room: { width: 500, depth: 400 }, kitchen }), 't', { offer, opening });
  assert.ok(result.ok, JSON.stringify(result));
  return createEditorMapper({ studioCtx }).projectToScene(result.project)!;
};
test('an assistant\'s kitchen has it too, over an open cabinet and not over one with doors', () => {
  const kitchen = (base: object, opening = false) => built([{ unit: 'base', against: 1, from: 50, width: 90, ...base }, { unit: 'sink-top' }], opening).wardrobes[0]!.state;
  assert.deepEqual([kitchen({}), kitchen({}, true), kitchen({ steps: [{ do: 'doors', layout: 'bay' }] })].map(state => falseFronts(state).length), [1, 1, 0]);
});
