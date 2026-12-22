// A piece whose sides are cut round the skirting board behind it (domain/wardrobe/skirting-cut.ts, the `cut-round` method):
// the notch in every board and file that is cut from it, that the piece still stands and is held together, when it cannot
// be cut, and that the cut follows the room, the piece and what a person or an agent chooses.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { checkSpecFor } from '../../src/app/agent-design';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorModel } from '../../src/application/projects/editor-model.js';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createMakeReport } from '../../src/application/spec/make-report';
import { METHODS } from '../../src/domain/construction/methods';
import { pieceMethods, withMethod } from '../../src/domain/construction/piece-methods';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { cuttingList } from '../../src/domain/drawings/cutting-list';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { unitDetailLegend, unitDetailViews } from '../../src/domain/drawings/unit-detail';
import { compilePartProgram } from '../../src/domain/factory/part-program';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { partSays } from '../../src/domain/make/make-parts';
import { partMeasures } from '../../src/domain/make/make-measures';
import { pieceAllPartDxf } from '../../src/domain/make/part-dxf';
import { skirtingInPlan, skirtingToCut } from '../../src/domain/pieces/piece-skirting';
import { createProject } from '../../src/domain/project/project';
import { setSkirting } from '../../src/domain/studio/skirting';
import { drawPlan } from '../../src/domain/studio/studio-draw';
import type { Studio } from '../../src/domain/studio/studio';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { skirtingCutProblem, type SkirtingCut } from '../../src/domain/wardrobe/skirting-cut';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createReportingHistory } from '../../src/presentation/editor/reporting-history';
import { notchBoard } from '../../src/presentation/viewport/notched-board-3d';
import { alone } from './rule-fixtures';
import { constructionCases } from './construction-cases';
import { make, say } from './buildability-cases';

const S = PLATFORM_STUDIO, r = (n: number) => Math.round(n * 100) / 100;
const CUT: SkirtingCut = { height: 8, reach: 1.5 };
const wardrobe = (over: Partial<EditorState> = {}): EditorState => ({ ...createEditorState(S), w: 200, h: 220, d: 60, n: 2, secs: [[], [], [], [], [], []], plinthHeight: 10, doors: 'hinged', ...over }) as EditorState;
const cutRound = <D extends EditorDesign>(design: D, cut = CUT): D => ({ ...withMethod(design, 'skirting', 'cut-round'), skirtingCut: cut });
/** The corner cut out of a board: how high from the floor and how far in from the back of the piece. */
const notches = (design: EditorDesign) => cabinetBoards(S, design).flatMap(b => b.notch ? [[b.name, r(b.y0 + b.notch.height), r(b.z0 + b.notch.depth)]] : []);
/** A room `wide` between its side walls' faces, middle at 0, its back wall's face at z 0. */
const room = (wide = 400): Studio => {
  const x = wide / 2 + 5, plan = drawPlan(S, [{ x: -x, z: -5 }, { x, z: -5 }, { x, z: 395 }, { x: -x, z: 395 }], [], { thickness: 10, height: 240 }, () => null);
  assert.equal(plan.refused, undefined);
  return plan.studio;
};

test('the uprights on the floor are cut 5 mm wider than the skirting each way, and nothing else is; its plinth stands clear of the cut', () => {
  const design = cutRound(wardrobe()), boards = cabinetBoards(S, design), whole = cabinetBoards(S, wardrobe());
  assert.deepEqual(notches(design), [['Side', 8.5, 2], ['Side', 8.5, 2]]);
  for (const b of boards.filter(b => b.stock === 'plinth')) assert.ok(b.z0 >= 2, `${b.name} starts ${b.z0} cm in from the back`);
  const kept = (list: typeof boards) => list.filter(b => b.stock !== 'plinth').map(({ notch: _n, sideOutline: _s, note: _t, ...b }) => b);
  assert.deepEqual(kept(boards), kept(whole), 'the bottom, the back and every board over the plinth as before');
  assert.deepEqual(notches(wardrobe({ skirtingCut: undefined })), []);
  // Beside a section open to the floor the partition stands on the floor too.
  assert.deepEqual(notches(cutRound(wardrobe({ openFloors: [0] } as Partial<EditorState>))).map(([name]) => name), ['Side', 'Side', 'Partition']);
});

test('the cut is in the cutting list, the section, the workshop\'s files, Make and its measurements, as a corner taken out of the side', () => {
  const design = cutRound(wardrobe()), made = make(design)!, side = made.parts.find(p => p.name === 'Side')!, placed = placePieces(S, alone(design))[0]!;
  const rows = cuttingList(S, [placed]).flatMap(page => page.rows).filter(row => row.includes('Side'));
  assert.ok(rows.length && rows.every(row => row.some(cell => /notched 85 × 20 mm/.test(cell))), JSON.stringify(rows));
  const section = unitDetailViews(S, placed).find(v => /Section/.test(v.title))!;
  assert.ok(section.items.some(i => i.kind === 'line' && i.points.length === 6 && i.points.some(p => r(Math.abs(p.x)) === 20)), 'the side drawn with its corner out');
  assert.match(unitDetailLegend(S, placed).join(), /notched 85 × 20 mm round it/);
  const { outlineFinishedMm, route, finishedMm } = compilePartProgram(S, made, side, {}), area = outlineFinishedMm.reduce((sum, p, i) => { const q = outlineFinishedMm[(i + 1) % outlineFinishedMm.length]!; return sum + p.u * q.v - q.u * p.v; }, 0) / 2;
  assert.deepEqual([outlineFinishedMm.length, route], [6, 'cnc']);
  assert.equal(Math.round(finishedMm.length * finishedMm.width - Math.abs(area)), 85 * 20);
  const files = pieceAllPartDxf(S, made, 'x'), file = files.find(d => d.file.endsWith(`p${side.n}.dxf`))!;
  assert.ok(file.entities.some(e => e.kind === 'polyline' && e.points.length === 6), 'its outline is routed with the corner out');
  assert.match(partSays(side)!, /^notched 85 × 20 mm at the bottom back corner/);
  assert.deepEqual(partMeasures(side, false).map(m => r(m.length)).filter(l => l === 8.5 || l === 2), [2, 8.5]);
});

test('in the 3D view the side has its corner out where the skirting runs', () => {
  const design = cutRound(wardrobe()), side = cabinetBoards(S, design).find(b => b.notch)!, size = [side.x1 - side.x0, side.y1 - side.y0, side.z1 - side.z0] as const;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
  mesh.position.set((side.x0 + side.x1 - design.w) / 2, (side.y0 + side.y1) / 2, (side.z0 + side.z1 - design.d) / 2);
  notchBoard(mesh, side, design);
  mesh.updateMatrixWorld(true);
  const meets = (y: number, z: number) => new THREE.Raycaster(new THREE.Vector3(-200, y, z - design.d / 2), new THREE.Vector3(1, 0, 0)).intersectObject(mesh).length > 0;
  assert.deepEqual([meets(4, 1), meets(8, 1.5), meets(4, 2.5), meets(9, 1), meets(200, 30)], [false, false, true, true, true]);
});

test('cut round the skirting a piece is still held together, stands, opens and shuts: each kind of construction that stands on a plinth, one of each in every joint system', () => {
  const cases = constructionCases.flatMap(([name, design]) => {
    const made = cutRound(design, { height: 5, reach: 1.5 });
    return pieceMethods(made).skirting === 'cut-round' && notches(made).length ? [[name, design, made] as const] : [];
  });
  assert.ok(cases.length > 5, String(cases.length));
  for (const [name, plain, made] of cases) for (const joints of /^(wardrobe|shape-attic-none|shape-sloped-none)$/.test(name) ? METHODS.methodsOf('joints').map(m => m.key) : [pieceMethods(plain).joints!]) {
    const before = new Set(say(make(withMethod(plain, 'joints', joints))!));
    assert.deepEqual(say(make(withMethod(made, 'joints', joints))!).filter(d => !before.has(d)), [], `${name}, ${joints}`);
  }
});

test('it cannot be cut round where the bottom, the back or the legs would meet the skirting; the reason says what helps', () => {
  const why = (design: EditorDesign, cut: Partial<SkirtingCut> = {}) => skirtingCutProblem(design, { ...CUT, ...cut });
  assert.equal(why(wardrobe()), null);
  assert.equal(why(wardrobe({ plinthHeight: 8 })), null, 'as high as the plinth');
  assert.match(why(wardrobe(), { height: 18 })!, /18 cm high and the plinth 10 cm.*Take the skirting off.*plinth at least 18 cm/);
  assert.match(why(wardrobe({ stands: 'floor' }))!, /stand the piece on a plinth/);
  assert.match(why(wardrobe({ openFloors: [0], plinthHeight: 15 } as Partial<EditorState>), { height: 14 })!, /floor board/);
  assert.match(why(wardrobe({ d: 20 }))!, /deep/);
  const studio = room(), at = (design: EditorDesign, over = {}) => skirtingToCut(S, studio, { x: 0, y: 0, z: 30, angle: 0, design, ...over });
  assert.deepEqual(at(wardrobe())!.cut, CUT);
  assert.deepEqual(at(wardrobe(), { z: 30.5 })!.cut, { height: 8, reach: 1 }, 'half a centimetre off the wall it is cut that much less');
  assert.equal(at(wardrobe(), { z: 40 }), undefined);
  assert.equal(at(wardrobe({ stands: 'wall' }), { y: 40 }), undefined);
  assert.match(at(withMethod(wardrobe({ plinthHeight: 6 }), 'base', 'legs'))!.problem!, /legs/);
  assert.match(at(wardrobe(), { x: 100 })!.problem!, /right side stands against a wall.*filler strip/);
  assert.deepEqual(at(wardrobe({ wallStrips: { right: 5 } }), { x: 95 })!.cut, CUT);
  // Nothing is ever cut by halves: a design saved with a cut its plinth has no room for is whole.
  assert.deepEqual(notches(cutRound(wardrobe({ plinthHeight: 5 }))), []);
});

test('cut round, the skirting stays on the wall, and the plan has the foot of a filler strip cut round it too', () => {
  const studio = room(), design = cutRound(wardrobe({ wallStrips: { right: 5 } })), piece = { x: 95, y: 0, z: 30, angle: 0, design };
  assert.deepEqual(skirtingInPlan(S, studio, piece), { skirting: [], stripsCut: ['right'] });
  const made = make(design)!, notes = (options = {}) => assemblyPlan(made, options).steps.flatMap(s => s.fixes).flatMap(f => f.note ?? []).filter(n => /strip/.test(n)).join();
  assert.match(notes(skirtingInPlan(S, studio, piece)), /round the skirting board at its foot/);
  assert.doesNotMatch(notes(), /skirting/);
  assert.deepEqual(assemblyPlan(made, skirtingInPlan(S, studio, piece)).before, []);
});

/** The editor's scene, commands and history, with one piece in the room. */
function editor(state: EditorState, studio: Studio | null = room()) {
  const scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 30, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2, studio: studio ?? undefined } as EditorScene;
  const model = createEditorModel(S, scene), told: string[] = [], said: string[] = [];
  const { history, sceneHistory } = createReportingHistory(S, model, undefined, m => { told.push(JSON.stringify(m)); }, m => { told.push(...m); });
  const commands = createSceneCommands(() => model.scene, { studioCtx: S, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint, report: m => said.push(m) });
  const piece = () => model.scene.wardrobes[0]!;
  /** An edit made past the commands, as a drag makes one. */
  const edit = (change: () => void) => { history.checkpoint(model.snapshot()); change(); return settled(); };
  return { model, commands, sceneHistory, told, said, piece, edit, cut: () => piece().state.skirtingCut };
}
const settled = () => new Promise<void>(done => { setImmediate(done); });

test('Size offers it only where a skirting is behind the piece, and one undo step takes the choice back', async () => {
  const e = editor(wardrobe());
  assert.deepEqual([e.commands.skirtingOffer()!.methods.map(m => m.key), e.commands.skirtingOffer()!.chosen], [['taken-off', 'cut-round'], 'taken-off']);
  assert.ok(e.commands.setSkirtingBehind('cut-round'), e.said.join());
  await settled();
  assert.deepEqual([e.cut(), e.commands.skirtingOffer()!.chosen], [CUT, 'cut-round']);
  assert.equal(e.commands.setSkirtingBehind('cut-round'), false, 'it is so already');
  e.sceneHistory.undo();
  assert.deepEqual([e.cut(), e.commands.skirtingOffer()!.chosen], [undefined, 'taken-off']);
  assert.equal(editor(wardrobe(), setSkirting(room(), 'none')).commands.skirtingOffer(), undefined);
  assert.equal(editor(wardrobe(), null).commands.skirtingOffer(), undefined);
  assert.equal(editor(createKitchenDesign(S, 'base') as EditorState).commands.skirtingOffer(), undefined);
  const high = editor(wardrobe(), setSkirting(room(), { height: 18 }));
  assert.equal(high.commands.setSkirtingBehind('cut-round'), false);
  assert.match(high.said.at(-1)!, /18 cm high and the plinth 10 cm/);
  assert.equal(high.cut(), undefined);
});

test('the cut follows the piece and the room: off the wall and with no skirting the sides are whole, higher than the plinth it says why, and it comes back', async () => {
  const e = editor(wardrobe());
  e.commands.setSkirtingBehind('cut-round');
  await settled();
  await e.edit(() => { e.piece().z = 60; });
  assert.deepEqual([e.cut(), e.told], [undefined, []]);
  await e.edit(() => { e.piece().z = 30; });
  assert.deepEqual(e.cut(), CUT);
  const skirting = (value: Parameters<typeof setSkirting>[1]) => e.edit(() => { e.model.scene.studio = setSkirting(e.model.scene.studio!, value); });
  await skirting({ height: 9.5, thickness: 2 });
  assert.deepEqual([e.cut(), notches(e.piece().state)[0]], [{ height: 9.5, reach: 2 }, ['Side', 10, 2.5]]);
  await skirting('none');
  assert.deepEqual([e.cut(), e.told], [undefined, []]);
  await skirting({ height: 12, thickness: 1.5 });
  assert.deepEqual([e.cut(), e.told], [undefined, []]);
  await skirting({ height: 8 });
  await skirting({ height: 14 });
  assert.equal(e.cut(), undefined);
  assert.match(e.told.join(), /Wardrobe 1: its sides are no longer cut round the skirting.*14 cm high/);
  await e.edit(() => { e.piece().state.plinthHeight = 14; });
  assert.deepEqual(e.cut(), { height: 14, reach: 1.5 }, 'a higher plinth gives it its cut back');
});

test('a saved design opens with its cut; one saved before has none and is built as it was', () => {
  const mapper = createEditorMapper({ studioCtx: S }), codec = createProjectCodec({ studioCtx: S });
  const opened = (state: EditorState) => {
    const scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 30, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2, studio: room() } as EditorScene;
    return mapper.projectToScene(codec.parseProject(JSON.parse(codec.serializeProject(mapper.sceneToProject(createProject('p', 'x'), scene)))))!.wardrobes[0]!.state;
  };
  const again = opened(cutRound(wardrobe()));
  assert.deepEqual([again.skirtingCut, pieceMethods(again).skirting], [CUT, 'cut-round']);
  const { skirtingCut, construction } = opened(wardrobe());
  assert.deepEqual([skirtingCut, construction?.methods?.skirting, pieceMethods(wardrobe()).skirting], [undefined, undefined, 'taken-off']);
});

test('an agent chooses it with a step and reads back what is done; it is refused with the reason Size gives, and the report says when it is gone', () => {
  type Result = ReturnType<typeof checkSpecFor>;
  const check = (spec: Record<string, unknown>, onto?: EditorScene) => checkSpecFor(S, { specVersion: 1, ...spec }, onto ? { onto } : {});
  const built = ({ result }: Result) => { assert.ok(result.ok, JSON.stringify(result)); return (result as unknown as { report: { wardrobes: any[] } }).report.wardrobes[0]; };
  const sceneOf = ({ project }: Result) => createEditorMapper({ studioCtx: S }).projectToScene(project!)! as EditorScene;
  const step = (scene: EditorScene, ...steps: unknown[]) => check({ edit: [{ piece: 1, steps }] }, scene), behind = (way: string) => ({ do: 'skirting-behind', way });
  const start = check({ room: { width: 400, depth: 300, height: 250 }, wardrobes: [{ against: 1, from: 50, width: 150 }] }), cut = step(sceneOf(start), behind('cut-round'));
  assert.deepEqual(built(start).skirting, { behind: 'taken-off' });
  assert.deepEqual(built(cut).skirting, { behind: 'cut-round', height: 8.5, depth: 2 });
  const [piece] = createMakeReport({ studioCtx: S }).makeReport(sceneOf(cut)).pieces;
  assert.ok(piece!.buildable, JSON.stringify(piece!.defects));
  assert.deepEqual(built(step(sceneOf(cut), behind('taken-off'))).skirting, { behind: 'taken-off' });
  const higher = built(check({ room: { skirting: { height: 18 } } }, sceneOf(cut)));
  assert.deepEqual(higher.skirting, { behind: 'taken-off' });
  assert.match(higher.warnings.join(), /no longer cut round the skirting/);
  const { result } = step(sceneOf(check({ room: { width: 400, depth: 300, height: 250, skirting: 'none' }, wardrobes: [{ against: 1, from: 50, width: 150 }] })), behind('cut-round'));
  assert.equal(result.ok, false);
  assert.match(JSON.stringify(result), /stands in no skirting board/);
});
