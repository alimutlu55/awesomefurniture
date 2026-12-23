// A bay open to the floor (furniture/domain/wardrobe/open-floor.ts): no floor board, its uprights standing on the room's floor. A
// setting of the bay any piece can have, that follows its bay through every edit, saving and Sketch.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { chooseInside, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createCabinetStates, createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { Misfit } from '../../src/build/application/projects/misfit';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { methodRefusal, withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { unitDetailViews } from '../../src/documents/domain/unit-detail';
import { SKETCH_BOARD } from '../../src/design/domain/sketch/sketch';
import { movePanel, removePanel, type SketchDrawing } from '../../src/ideas/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize, tidyFrame } from '../../src/ideas/domain/sketch/sketch-recognize';
import { createProject } from '../../src/design/domain/project/project';
import { plinthOf } from '../../src/furniture/domain/wardrobe/carcass';
import { openDoorSpaces } from '../../src/furniture/domain/wardrobe/door-shaping';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { fitting } from '../../src/design/domain/wardrobe/fittings';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { pieceMeasures } from '../../src/build/domain/make-measures';
import { FOOT_ROOM_CM, bayGroups, openFloorsOf } from '../../src/furniture/domain/wardrobe/open-floor';
import { offersOpenFloor, openFloorProblem } from '../../src/furniture/domain/wardrobe/open-floor-rules';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
import { make, say } from './buildability-cases';
import { PLATFORM_OFFER } from './platform-offer';
import { alone } from './rule-fixtures';
import { pieceOf } from '../helpers/worked';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

const S = PLATFORM_STUDIO;
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: S });
const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: S });
const drawer = (): EditorItem => ({ k: 'drawer', h: 22 });
/** A wardrobe of three bays, the middle one empty, drawers either side: on its plinth unless `over` says. */
const piece = (over: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(S), w: 180, h: 200, n: 3,
  secs: [[drawer()], [], [drawer()], [], [], []], ...over }) as EditorDesign;
/** Drawers either side of a 60 cm knee space, standing on the floor: a desk 140 cm wide. */
const kneeSpace = (): EditorDesign => ({ ...createEditorState(S, 'desk'), wt: [36.4, 60, 36.4, 1, 1, 1], openFloors: [1] }) as EditorDesign;
const stand = { floor: (d: EditorDesign) => ({ ...d, stands: 'floor' as const }), plinth: (d: EditorDesign) => withMethod(d, 'base', 'plinth-frame'), legs: (d: EditorDesign) => withMethod(d, 'base', 'legs') };
const boards = (d: EditorDesign, name: string) => cabinetBoards(S, d).filter(b => b.name === name);
const r = (n: number) => Math.round(n * 100) / 100;

for (const [how, on] of Object.entries(stand)) test(`open floor · ${how}: the base stops at the uprights either side, which stand where the piece's sides do; the plinth stops there too; the back starts over the feet`, () => {
  const d = on(piece({ openFloors: [1] })), closed = on(piece()), t = SKETCH_BOARD;
  const [left, right] = boards(d, 'Partition'), sides = boards(d, 'Side'), bases = boards(d, 'Base');
  assert.deepEqual(bases.map(b => [r(b.x0), r(b.x1)]), [[t, r(left!.x0)], [r(right!.x1), r(d.w - t)]], 'two short bases, up to the uprights');
  assert.ok(bases.every(b => r(b.y0) === plinthOf(d)), 'at the height the base has');
  for (const p of [left!, right!]) assert.equal(r(p.y0), r(sides[0]!.y0), 'an upright beside it stands as a side does');
  for (const p of boards(d, 'Plinth rail').concat(boards(d, 'Plinth board'))) assert.ok(p.x1 <= right!.x0 && p.x1 <= left!.x1 + .01 || p.x0 >= right!.x0 - .01, `no ${p.name.toLowerCase()} across it`);
  const back = boards(d, 'Back').find(b => b.x0 < d.w / 2 && b.x1 > d.w / 2)!;
  assert.equal(back.y0, FOOT_ROOM_CM);
  assert.ok(boards(closed, 'Base').length === 1 && boards(closed, 'Partition')[0]!.y0 > plinthOf(closed), 'with its floor board the uprights stand on one base');
});

test('open floor · it is built with every carcass, joint, base and back method: verifyPiece finds nothing', () => {
  let built = 0;
  const cases = [piece({ openFloors: [1] }), piece({ openFloors: [2], secs: [[drawer()], [drawer()], [], [], [], []] }), kneeSpace()];
  for (const design of cases) for (const on of Object.values(stand)) for (const carcass of METHODS.methodsOf('carcass')) for (const joints of METHODS.methodsOf('joints')) for (const back of METHODS.methodsOf('back')) {
    const d = withMethod(withMethod(withMethod(on(design), 'carcass', carcass.key), 'joints', joints.key), 'back', back.key);
    if (methodRefusal(d, 'carcass') || openFloorProblem(S, d, openFloorsOf(d).values().next().value!)) continue;
    assert.deepEqual(say(make(d)!), [], `${carcass.key}, ${joints.key}, ${back.key}`);
    built++;
  }
  assert.ok(built > 60, `${built} built`);
});

test('open floor · its clear height is measured from the room\'s floor: in the view, in Make and on the drawing', () => {
  const d = kneeSpace(), space = createWardrobeGeometry(S, () => d).sectionSpaceMeasurements(1, null);
  assert.equal(r(space.h + space.foot), 73.2, 'the desk is 75 cm high, its top 1.8');
  const heights = (design: EditorDesign) => pieceMeasures(make(design)!).filter(m => m.a[0] === m.b[0] && m.a[0] > 40 && m.a[0] < 100 && m.a[1] !== m.b[1]).map(m => r(m.length));
  assert.deepEqual([heights(d), heights({ ...d, openFloors: undefined })], [[73.2], [71.4]]);
  const marks = (design: EditorDesign) => JSON.stringify(unitDetailViews(S, placePieces(S, alone(design))[0]!));
  assert.ok(marks(d).includes('"stops":[0,732]') && !marks({ ...d, openFloors: undefined }).includes('"stops":[0,732]'));
});

test('open floor · where it can be: not on the wall, behind sliding doors, over every bay, or with an upright left in the air on legs', () => {
  assert.ok(offersOpenFloor(S, piece(), 1));
  assert.ok(offersOpenFloor(S, piece(), 0), 'a bay at the end, whose side stands as a panel leg');
  assert.ok(offersOpenFloor(S, piece({ openFloors: [1] }), 1), 'the choice stays on a bay that is open');
  const no: [string, EditorDesign, number][] = [['hung', piece({ stands: 'wall' }), 1], ['one bay', piece({ n: 1 }), 0], ['the last floor board', piece({ openFloors: [0, 1] }), 2],
    ['the end bay on legs', stand.legs(piece()), 0], ['beside an open one on legs', stand.legs(piece({ openFloors: [1], n: 4 })), 2],
    ['sliding doors', piece({ doors: 'hinged', fronts: { sliding: {} } as never }), 1]];
  for (const [what, design, bay] of no) assert.equal(offersOpenFloor(S, design, bay), false, what);
  assert.ok(offersOpenFloor(S, stand.legs(piece()), 1), 'between two bays on legs');
});

test('open floor · what stands on the floor board, or closes on it, has to go first; what hangs or stands higher stays', () => {
  const secs = (items: EditorItem[]) => [[drawer()], items, [drawer()], [], [], []];
  for (const k of ['drawer', 'shelf', 'shoe', 'basket'] as const) assert.match(openFloorProblem(S, piece({ secs: secs([{ k, h: fitting(k)!.height }]) }), 1)!, /floor board to stand on/, k);
  assert.equal(openFloorProblem(S, piece({ secs: secs([{ k: 'short', h: 106 }]) }), 1), undefined, 'a rail hangs from the uprights');
  assert.equal(openFloorProblem(S, piece({ secs: secs([{ k: 'drawer', h: 22, y: 60 }]) }), 1), undefined, 'a drawer over the knees');
  assert.match(openFloorProblem(S, piece({ dividers: [{ i: 1, orientation: 'vertical', x: 28, y0: 0, y1: 60 }] }), 1)!, /divider/);
  assert.match(openFloorProblem(S, piece({ doors: 'hinged' }), 1)!, /door/);
});

test('open floor · no door is offered or hung over its foot', () => {
  const d = piece({ openFloors: [1] }), widths = sectionWidths(S, d);
  assert.deepEqual(openDoorSpaces(S, d, widths).map(s => s.bay), [0, 2]);
  assert.deepEqual(openDoorSpaces(S, piece(), widths).map(s => s.bay), [0, 1, 2]);
});

/** The design commands on one piece, with what they said and how many undo steps they took. */
function editing(state: EditorDesign, bay = 0) {
  const said: string[] = [], piece = pieceOf(state, { bay });
  let steps = 0;
  const commands = createDesignCommands(S, () => piece, { report: m => { said.push(m); }, checkpoint: () => { steps++; } }, { fittings: undefined, items: S, limits: S.limits });
  return { state, said, commands, steps: () => steps, chooseBay: (to: number) => chooseInside(piece, { bay: to }) };
}

test('open floor · set and taken back, one undo step each; refused with the reason and nothing changed', () => {
  const e = editing(piece());
  assert.ok(e.commands.setBayFloor(1, true));
  assert.deepEqual(e.state.openFloors, [1]);
  assert.ok(!e.commands.setBayFloor(1, true), 'nothing to do');
  assert.ok(!e.commands.setBayFloor(0, true));
  assert.match(e.said.at(-1)!, /^Section 1 .*drawer/);
  assert.ok(e.commands.setBayFloor(1, false));
  assert.equal(e.state.openFloors, undefined);
  assert.equal(e.steps(), 2);
});

test('open floor · it follows its bay as bays are split, added and joined', () => {
  const empty = [[], [], [], [], [], []], split = editing(piece({ openFloors: [1], w: 240, secs: empty }));
  const now = () => [split.state.n, split.state.openFloors];
  split.commands.splitBay();
  assert.deepEqual(now(), [4, [2]], 'a bay before it split: it moves on');
  split.chooseBay(2);
  split.commands.splitBay();
  assert.deepEqual(now(), [5, [2, 3]], 'split itself: both halves are open');
  split.commands.changeSections(-1);
  assert.deepEqual(now(), [4, [2]], 'joined again: still open');
  split.commands.changeSections(1);
  assert.deepEqual(now(), [5, [2, 3]], 'and parted by Sections');
  split.chooseBay(3);
  split.commands.changeSections(-1);
  split.chooseBay(0);
  split.commands.changeSections(-1);
  assert.deepEqual(now(), [3, [1]], 'two bays before it joined: it moves back');
  split.chooseBay(1);
  split.commands.changeSections(-1);
  assert.deepEqual(now(), [2, undefined], 'joined with a bay that has a floor board');
  assert.match(split.said.at(-1)!, /floor board/);
  const folded = (id: string): EditorItem => ({ id, k: 'folded', purpose: 'folded', h: 22.8 });
  const kept = editing(piece({ openFloors: [1], w: 123.6, profile: { ...piece().profile, needs: { short: 0, long: 0, pants: 0, folded: 12, shoes: 0, small: 0 }, growth: 0, upper: 'none' } as never, secs: [[folded('a')], [], [folded('b')], [], [], []] }), 1);
  kept.commands.changeSections(-1);
  assert.deepEqual([kept.state.n, kept.state.openFloors, kept.state.secs[1]!.map(it => it.id)], [2, undefined, ['b']], 'what stood in the other one stands on a floor board still');
});

test('open floor · Auto design gives the bay its floor board back where its layout needs one, and says so', () => {
  const e = editing(piece({ openFloors: [1] }));
  e.commands.autofill(1);
  assert.ok(e.state.secs[1]!.length);
  assert.equal(openFloorsOf(e.state).size, e.said.some(m => /floor board back/.test(m)) ? 0 : 1);
  assert.equal(openFloorProblem(S, e.state, 1) === undefined || !openFloorsOf(e.state).size, true, 'never open under what stands on it');
});

const sceneOf = (state: EditorDesign): EditorScene => ({ wardrobes: [{ id: 1, name: 'Piece 1', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 }) as EditorScene;
const saved = (state: EditorDesign) => deserializeProject(serializeProject(sceneToProject(createProject('p', 'Piece'), sceneOf(state))));

test('open floor · saved with its section and read back; a design saved before has every floor board', () => {
  const project = saved(piece({ openFloors: [1] }));
  assert.deepEqual(project.wardrobes[0]!.sections.map(s => s.openFloor), [undefined, true, undefined]);
  assert.deepEqual(projectToScene(project)!.wardrobes[0]!.state.openFloors, [1]);
  assert.ok(!('openFloors' in projectToScene(saved(piece()))!.wardrobes[0]!.state));
});

/** A scene with the editor's own way in for edits over it, so the edit gate is there (editor-edits.ts). */
function editor(state: EditorDesign) {
  const model = createEditorModel(S, sceneOf(state)), refused: Misfit[] = [];
  const { history } = createEditorEdits(S, model, { refused: m => { refused.push(m); } });
  const effects = { checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint };
  return { model, history, refused, scene: createSceneCommands(() => model.scene, { studioCtx: S, ...effects }),
    design: createDesignCommands(S, () => model.scene.wardrobes[0]!, effects, { fittings: undefined, items: S, limits: S.limits }), state: () => model.scene.wardrobes[0]!.state };
}
const settled = () => new Promise<void>(done => { setImmediate(done); });

test('open floor · an edit that would leave something without its floor board is put back with the reason', async () => {
  const e = editor(piece({ openFloors: [1] }));
  chooseInside(e.model.activeCabinet(), { bay: 1 });
  e.design.addMod('drawer');
  await settled();
  assert.equal(e.state().secs[1]!.length, 0);
  assert.match(e.refused[0]!.what, /section 2 .*drawer needs a floor board/);
  e.scene.setCabinetSize('w', 200);
  await settled();
  assert.deepEqual([e.state().w, e.state().openFloors, e.refused.length], [200, [1], 1], 'a new size keeps it');
  e.history.undo();
  assert.deepEqual([e.state().w, e.state().openFloors], [180, [1]]);
});

test('open floor · duplicated with the piece, and gone when a piece with none of its own is reset', () => {
  const scene = sceneOf(kneeSpace()), commands = createSceneCommands(() => scene, { studioCtx: S });
  const copy = commands.addCabinet(true)!;
  assert.deepEqual(copy.state.openFloors, [1]);
  const { resetCabinetState } = createCabinetStates({ studioCtx: S });
  assert.equal((resetCabinetState(piece({ openFloors: [1] }), preset => createEditorState(S, preset)) as EditorDesign).openFloors, undefined);
});

test('open floor · into Sketch and back: the piece is the piece, its base drawn with a gap', () => {
  const desk = kneeSpace(), cabinet = { id: 1, name: 'Desk 1', x: 0, y: 0, z: 0, angle: 0, state: desk, chosen: nothingChosen() } as EditorCabinet;
  const sketches = createSketchCommands({ active: () => cabinet, checkpoint: () => {}, studioCtx: S }), read = sketches.read();
  assert.ok(read.ok);
  const drawing = drawingFromSketch(read.sketch, { x: 0 }, SKETCH_BOARD, plinthOf(desk));
  assert.deepEqual(drawing.floorGaps, [{ from: 40, to: 100 }]);
  const back = recognize(tidyFrame(drawing));
  assert.deepEqual(back.sketch, read.sketch);
  const before = structuredClone(desk);
  assert.deepEqual(sketches.redraw(back.sketch!), []);
  assert.deepEqual([cabinet.state.openFloors, sectionWidths(S, cabinet.state)], [before.openFloors, sectionWidths(S, before)]);
});

test('open floor · in Sketch the gap goes with its section: made wider, parted by an upright, joined with the drawers beside it', () => {
  const read = createSketchCommands({ active: () => ({ id: 1, name: 'Desk', x: 0, y: 0, z: 0, angle: 0, state: kneeSpace(), chosen: nothingChosen() }) as EditorCabinet, checkpoint: () => {}, studioCtx: S }).read();
  assert.ok(read.ok);
  const start = drawingFromSketch(read.sketch, { x: 0 }, SKETCH_BOARD, 0), open = (d: SketchDrawing) => recognize(d).cells.filter(c => c.cell.floor === 'open').map(c => [c.rect.x0, c.rect.x1]);
  const [left, right] = start.panels.filter(p => p.axis === 'v').slice(2), y = { from: left!.from, to: left!.to };
  assert.deepEqual(open(start), [[40, 100]]);
  // Widened twice over, a step at a time, it is still the open one.
  let wide = start;
  for (const at of [109, 118]) wide = tidyFrame(movePanel(wide, right!.id, at, 0).drawing);
  assert.deepEqual(open(wide), [[40, 117.1]]);
  assert.deepEqual(open(tidyFrame({ ...start, panels: [...start.panels, { id: 'new', axis: 'v', at: 70, ...y }] })), [[40, 69.1], [70.9, 100]]);
  assert.deepEqual(open(tidyFrame(removePanel(start, left!.id))), [], 'the drawers now stand in it');
});

test('open floor · a sketch asks for it only where it can be', () => {
  const sketches = createSketchCommands({ active: () => { throw new Error('none'); }, checkpoint: () => {}, studioCtx: S });
  const says = (node: object) => sketches.check({ version: 1, w: 140, h: 200, d: 60, root: node } as never).problems.map(p => `${p.path}: ${p.message}`).join('; ');
  const open = { fill: 'empty', front: 'open', floor: 'open' }, plain = { fill: 'empty', front: 'open' };
  assert.equal(says({ axis: 'v', at: 60, a: plain, b: open }), '');
  assert.match(says(open), /^: .*one section has to keep/);
  assert.match(says({ axis: 'v', at: 60, a: plain, b: { fill: 'drawers', count: 8, front: 'open', floor: 'open' } }), /^b: .*drawer needs a floor board/);
  assert.match(says({ axis: 'v', at: 60, a: plain, b: { axis: 'h', at: 60, a: plain, b: open } }), /^bb: Only the space at the foot/);
});

test('open floor · neighbouring bays alike are one group', () => {
  assert.deepEqual(bayGroups({ n: 4, openFloors: [1, 2] }), [{ from: 0, to: 0, open: false }, { from: 1, to: 2, open: true }, { from: 3, to: 3, open: false }]);
});

test('open floor · an agent opens a bay with a step and reads it back; one that cannot be open says why', () => {
  const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
  const build = (steps: object[]) => buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 200, height: 240, depth: 60, steps: [{ do: 'bays', count: 3 }, ...steps] }] }), 'p', { offer: PLATFORM_OFFER });
  const open = build([{ do: 'bay-floor', bay: 2, floor: 'open' }]), refused = build([{ do: 'add-fitting', bay: 2, kind: 'drawer' }, { do: 'bay-floor', bay: 2, floor: 'open' }]);
  assert.ok(open.ok && !refused.ok);
  assert.deepEqual(open.report.wardrobes[0]!.sections.map(s => s.floor), [undefined, 'open', undefined]);
  assert.match(refused.problems[0]!.path, /steps\[2\]/);
  assert.match(refused.problems[0]!.message, /drawer needs a floor board/);
});
