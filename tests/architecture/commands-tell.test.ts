// Every command that changes the design says so before it returns (design-edits.ts), so whoever calls one has nothing to
// redraw. A new command is sorted here first: it edits, it follows something held, or it only looks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createMakeCommands } from '../../src/build/application/commands/make-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start.js';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import type { WardrobeShape } from '../../src/design/domain/wardrobe/shape/outline';
import { setRoomHeight } from '../../src/room/domain/room-part-tools';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { room, wardrobe } from '../helpers/piece-in-room';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

function editor() {
  const scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 30, angle: 0, state: wardrobe({ w: 120, h: 200, n: 2 }), chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2, studio: room(600) } as EditorScene;
  const model = createEditorModel(S, scene), told: string[] = [], said: string[] = [], edits = createEditorEdits(S, model);
  edits.changes.listen(() => { told.push(model.snapshot()); });
  const effects = { checkpoint: () => edits.history.checkpoint(), discardCheckpoint: edits.history.discardCheckpoint, report: (message: string) => { said.push(message); } };
  const scenes = createSceneCommands(() => model.scene, { ...effects, studioCtx: S });
  const makes = createMakeCommands(S, () => model.scene, { ...effects, limits: S.limits, materials: S.offered('materials').map(entry => entry.item), methods: S });
  return { model, told, said, all: { ...edits.telling(scenes), ...edits.telling(makes) }, piece: () => model.scene.wardrobes.find(w => w.id === model.scene.activeWardrobe)!, room: () => model.scene.studio! };
}
type Editor = ReturnType<typeof editor>;
const settled = () => new Promise<void>(done => { setImmediate(done); });

/** What only reads the design, or works something out on a copy of it. */
const LOOKS = ['roundsCorners', 'wallStripOffers', 'shapeEditProblem', 'growFrontShape', 'frontShape', 'studioProblem', 'standingAgainst', 'placeNewCabinet', 'fillWall', 'wallSnap',
  'pieceProblem', 'fixtureProblem', 'furnishingProblem', 'dragPiece', 'alignSnap', 'fillableGap', 'fillableSpace', 'fillOffer', 'ceilingOffer', 'wallsAround'];
/** What moves or fits something while it is held: whoever holds it takes the step to undo once it is let go. */
const HELD = ['carryWardrobes', 'followCeilings', 'previewRotation', 'previewTranslation', 'restorePose', 'settleCabinet', 'previewPiece', 'restorePiece'];

const base = (e: Editor) => { e.all.removeCabinet(); e.all.addKitchenUnit('base'); }, hob = (e: Editor) => { base(e); e.all.addKitchenUnit('hob-top', { beside: true }); };
/** An open bookcase whose shelves carry more than they can. */
const loaded = (e: Editor) => {
  e.piece().state = { ...e.piece().state, ...createEditorState(S, 'bookcase'), w: 80, h: 200, d: 35, n: 1, wt: [764, 100, 100, 100, 100, 100], doors: 'none', dividers: [],
    secs: [[29.9, 61.6, 93.3, 125, 156.7].map(y => ({ k: 'shelf', h: 31.7, purpose: 'accessories', x: 0, w: 76.4, y })), [], [], [], [], []] } as never;
};
/** A hob that stands beside every cabinet, on no worktop. */
const apart = (e: Editor) => { hob(e); e.piece().x += 120; };
const two = (e: Editor) => { e.all.addCabinet(); }, toilet = (e: Editor) => { e.all.addStudioFixture('toilet'); }, bed = (e: Editor) => { e.all.addStudioFurnishing('bed'); };
const fixture = (e: Editor) => ({ family: 'fixture' as const, id: e.room().fixtures![0]!.id }), furnishing = (e: Editor) => ({ family: 'furnishing' as const, id: e.room().furnishings![0]!.id });
const decor = (e: Editor) => ['egger-u968-pm', 'egger-h3170-st12'].find(id => id !== e.piece().state.materials?.carcassDecorId)!;
const stepped = (e: Editor): WardrobeShape => ({ ...e.all.frontShape({ template: 'custom', top: [{ x: 0, y: 200 }, { x: 60, y: 200 }, { x: 60, y: 150 }, { x: 120, y: 150 }] } as WardrobeShape) });

/** What each command that edits is asked here, on the design `on` made ready. */
const EDITS: Record<string, { on?: (e: Editor) => void; ask(e: Editor): unknown }> = {
  // The room and what stands in it.
  addStudioRoom: { ask: e => e.all.addStudioRoom('none') },
  placeStudio: { ask: e => e.all.placeStudio('none') },
  editStudio: { ask: e => e.all.editStudio(s => setRoomHeight(s, 260)) },
  resizeWallLength: { ask: e => e.all.resizeWallLength(e.room().walls[0]!.id, 500) },
  addStudioWall: { ask: e => e.all.addStudioWall() },
  addStudioOpening: { ask: e => e.all.addStudioOpening('window') },
  addStudioCeiling: { ask: e => e.all.addStudioCeiling('slope') },
  setMaxReach: { ask: e => e.all.setMaxReach(200) },
  addPiece: { ask: e => e.all.addPiece({ family: 'fixture', id: 'toilet' }) },
  duplicatePiece: { on: toilet, ask: e => e.all.duplicatePiece(fixture(e)) },
  removePiece: { on: toilet, ask: e => e.all.removePiece(fixture(e)) },
  commitPiece: { on: toilet, ask: e => e.all.commitPiece(fixture(e), { action: 'size', axis: 'depth', value: 60 }) },
  addStudioFixture: { ask: e => e.all.addStudioFixture('toilet') },
  editFixture: { on: toilet, ask: e => e.all.editFixture(fixture(e).id, s => ({ ...s, fixtures: s.fixtures!.map(f => ({ ...f, offset: f.offset + 20 })) })) },
  setFixtureSetup: { on: toilet, ask: e => e.all.setFixtureSetup(fixture(e).id, 'visible') },
  duplicateStudioFixture: { on: toilet, ask: e => e.all.duplicateStudioFixture(fixture(e).id) },
  removeStudioFixture: { on: toilet, ask: e => e.all.removeStudioFixture(fixture(e).id) },
  addStudioFurnishing: { ask: e => e.all.addStudioFurnishing('bed') },
  editFurnishing: { on: bed, ask: e => e.all.editFurnishing(furnishing(e).id, s => ({ ...s, furnishings: s.furnishings!.map(f => ({ ...f, z: f.z + 20 })) })) },
  turnStudioFurnishing: { on: e => { bed(e); e.all.editFurnishing(furnishing(e).id, s => ({ ...s, furnishings: s.furnishings!.map(f => ({ ...f, z: f.z + 100 })) })); }, ask: e => e.all.turnStudioFurnishing(furnishing(e).id) },
  duplicateStudioFurnishing: { on: bed, ask: e => e.all.duplicateStudioFurnishing(furnishing(e).id) },
  removeStudioFurnishing: { on: bed, ask: e => e.all.removeStudioFurnishing(furnishing(e).id) },
  // The pieces: which there are, and where.
  resetScene: { ask: e => e.all.resetScene() },
  resetCabinet: { ask: e => e.all.resetCabinet() },
  addCabinet: { ask: e => e.all.addCabinet() },
  removeCabinet: { ask: e => e.all.removeCabinet() },
  setCabinetPose: { ask: e => e.all.setCabinetPose('x', 50) },
  commitCabinetMove: { ask: e => e.all.commitCabinetMove(e.piece(), { x: 80, z: 30, angle: 0 }) },
  commitCabinetTurn: { ask: e => e.all.commitCabinetTurn(e.piece(), 90, { x: 0, z: 150 }) },
  movePieces: { ask: e => e.all.movePieces([{ piece: 1, x: 60, z: 30, angle: 0 }]) },
  setCabinetSize: { ask: e => e.all.setCabinetSize('w', 140, true) },
  fillSpace: { ask: e => e.all.fillSpace() },
  fillHeight: { ask: e => e.all.fillHeight() },
  // One piece: its shape, what it stands on and how it is made.
  applyShapeTemplate: { ask: e => e.all.applyShapeTemplate('sloped') },
  setShape: { ask: e => e.all.setShape(stepped(e)) },
  setPieceCorners: { ask: e => e.all.setPieceCorners({ topLeft: true, r: 20 }) },
  setLegs: { on: e => { e.all.setPieceStand('legs'); }, ask: e => e.all.setLegs({ heightMm: 200 }) },
  setPieceStand: { ask: e => e.all.setPieceStand('floor') },
  setTop: { ask: e => e.all.setTop({ frontMm: 10 }) },
  setWallStrip: { on: e => { e.all.fillSpace(); }, ask: e => e.all.setWallStrip('left', 4) },
  setPanelThickness: { ask: e => e.all.setPanelThickness(1, { kind: 'wardrobe' }, 25) },
  thickerShelves: { on: loaded, ask: e => e.all.thickerShelves(1, 0) },
  setMethod: { on: base, ask: e => e.all.setMethod(e.piece().id, 'carcass', 'rail-top') },
  setConstruction: { ask: e => e.all.setConstruction(1, { back: 'grooved' }) },
  // Finishes, of one piece or of several.
  setCabinetFinish: { ask: e => e.all.setCabinetFinish(e.piece(), 'fronts', decor(e)) },
  paintPiece: { ask: e => e.all.paintPiece(1, { kind: 'decor', zone: 'carcass', id: decor(e) }) },
  paintSomePieces: { on: two, ask: e => e.all.paintSomePieces([1, 2], { kind: 'decor', zone: 'carcass', id: decor(e) }) },
  changePieces: { on: two, ask: e => e.all.changePieces([1, 2], piece => { piece.state.doors = 'glass'; }) },
  paintEveryPiece: { on: two, ask: e => e.all.paintEveryPiece({ kind: 'decor', zone: 'carcass', id: decor(e) }) },
  paintAllDecor: { on: two, ask: e => e.all.paintAllDecor('fronts', decor(e)) },
  paintAllPalette: { on: two, ask: e => e.all.paintAllPalette('light-oak-angora') },
  setAllLinkedDecors: { on: two, ask: e => e.all.setAllLinkedDecors(false) },
  setAllHandleFinish: { on: two, ask: e => e.all.setAllHandleFinish('matte_black') },
  setAllHandles: { on: two, ask: e => e.all.setAllHandles('knob') },
  setAllAccessoryFinish: { on: two, ask: e => e.all.setAllAccessoryFinish('matte_black') },
  matchAllToActive: { on: e => { two(e); e.all.paintPiece(e.piece().id, { kind: 'decor', zone: 'carcass', id: decor(e) }); }, ask: e => e.all.matchAllToActive() },
  // Kitchens.
  addKitchenUnit: { ask: e => e.all.addKitchenUnit('base') },
  duplicateKitchenUnit: { on: base, ask: e => e.all.duplicateKitchenUnit() },
  arrayKitchenUnit: { on: base, ask: e => e.all.arrayKitchenUnit(2, 1) },
  extendKitchenRun: { on: base, ask: e => e.all.extendKitchenRun(1) },
  setKitchenConstruction: { on: base, ask: e => e.all.setKitchenConstruction('worktopThickness', 3) },
  setHobKind: { on: hob, ask: e => e.all.setHobKind('gas') },
  moveOntoWorktop: { on: apart, ask: e => e.all.moveOntoWorktop(e.piece().id) },
  putCabinetUnder: { on: apart, ask: e => e.all.putCabinetUnder(e.piece().id) },
  centreOverHob: { on: e => { hob(e); e.all.addKitchenUnit('hood'); e.piece().x += 30; }, ask: e => e.all.centreOverHob(e.piece().id) },
};

test('every command edits, follows what is held, or only looks', () => {
  const sorted = [...LOOKS, ...HELD, ...Object.keys(EDITS)];
  assert.deepEqual(Object.keys(editor().all).filter(name => !sorted.includes(name)), [], 'sort these');
  assert.deepEqual(sorted.filter((name, i) => !(name in editor().all) || sorted.indexOf(name) !== i), [], 'these are gone, or stand here twice');
});

for (const [name, { on, ask }] of Object.entries(EDITS)) test(`${name} tells before it returns`, async () => {
  const e = editor();
  on?.(e);
  await settled();
  const before = e.model.snapshot();
  e.told.length = 0;
  assert.ok(ask(e) !== false, e.said.join());
  assert.notEqual(e.model.snapshot(), before, 'it changed something: ' + e.said.join());
  assert.deepEqual(e.told, [e.model.snapshot()], 'told once, of the design as it now is');
});
