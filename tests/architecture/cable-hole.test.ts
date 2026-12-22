// A section's cable hole (domain/wardrobe/cable-hole.ts): a round hole with a grommet in the top over it or the back behind
// it. A setting of the section, made by Make where the piece's rule puts it, that follows its section through every edit.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { type LostCableHole, cableHoleLost } from '../../src/application/projects/cable-settling';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createEditorModel } from '../../src/application/projects/editor-model';
import type { EditorCabinet, EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createCabinetStates, createEditorState } from '../../src/application/projects/editor-state';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { METHODS } from '../../src/domain/construction/methods';
import { methodRefusal, withMethod } from '../../src/domain/construction/piece-methods';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { partProgramToCix } from '../../src/domain/factory/cam/cix-post';
import { partProgramToDxf } from '../../src/domain/factory/cam/dxf-post';
import { partProgramToMpr } from '../../src/domain/factory/cam/mpr-post';
import { compilePartProgram } from '../../src/domain/factory/part-program';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { cableHoleProblem } from '../../src/domain/make/cable-hole-check';
import { createProject } from '../../src/domain/project/project';
import { SKETCH_BOARD } from '../../src/domain/sketch/sketch';
import { movePanel } from '../../src/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize, tidyFrame } from '../../src/domain/sketch/sketch-recognize';
import { type CableHole, carriedCableHoles } from '../../src/domain/wardrobe/cable-hole';
import { cablePlace, offersCableHole } from '../../src/domain/wardrobe/cable-hole-rules';
import { plinthOf } from '../../src/domain/wardrobe/carcass';
import type { EditorDesign, EditorItem } from '../../src/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createReportingHistory } from '../../src/presentation/editor/reporting-history';
import { createCabinetAccents } from '../../src/presentation/viewport/cabinet-accents';
import { make, say } from './buildability-cases';
import { PLATFORM_OFFER } from './platform-offer';
import { alone } from './rule-fixtures';

const S = PLATFORM_STUDIO;
const TOP = (bay: number): CableHole => ({ bay, in: 'top' }), BACK = (bay: number): CableHole => ({ bay, in: 'back' });
const drawer = (over: Partial<EditorItem> = {}): EditorItem => ({ k: 'drawer', h: 22, ...over });
/** A sideboard of two empty sections, with whatever `over` says. */
const sideboard = (over: Partial<EditorState> = {}): EditorState => ({ ...createEditorState(S, 'sideboard', true), n: 2, wt: [100, 100, 1, 1, 1, 1], ...over }) as EditorState;
const r = (n: number) => Math.round(n * 100) / 100;
const place = (design: EditorDesign, hole: CableHole) => { const answer = cablePlace(S, design, hole); assert.ok('place' in answer, JSON.stringify(answer)); return answer.place; };
const middles = (design: EditorDesign) => { const uprights = cabinetBoards(S, design).filter(b => b.role === 'partition' || b.role === 'side').sort((a, b) => a.x0 - b.x0); return uprights.slice(1).map((b, i) => (uprights[i]!.x1 + b.x0) / 2); };

test('cable hole · a new desk has one in its top over the knees, a new TV unit one behind its open middle; no other preset has any', () => {
  assert.deepEqual(createEditorState(S, 'desk').cableHoles, [TOP(1)]);
  assert.deepEqual(createEditorState(S, 'tv-unit').cableHoles, [BACK(1)]);
  assert.ok(!createEditorState(S, 'sideboard').cableHoles && !createEditorState(S).cableHoles);
});

test('cable hole · a business that offers no grommet: the desk opens without one, and no section is offered any', () => {
  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
  const found = resolveCatalog(profile, { business: 'minimal' });
  assert.ok(found.ok);
  const studio = studioContext(found.catalog), desk = createEditorState(studio, 'desk');
  assert.ok(desk.n === 3 && !desk.cableHoles);
  assert.ok(!offersCableHole(studio, desk, TOP(1)));
  assert.match(cableHoleProblem(studio, desk, TOP(1))!, /no cable grommet is offered/);
});

test('cable hole · it stands on the middle of its section: 40 mm of top behind it, in the back just over the floor board', () => {
  for (const design of [createEditorState(S, 'desk'), createEditorState(S, 'tv-unit'), sideboard()]) {
    const bay = 1, top = place(design, TOP(bay)), back = place(design, BACK(bay)), boards = cabinetBoards(S, design), middle = middles(design)[bay]!;
    assert.ok(Math.abs(top.at[0] - middle) < .051 && Math.abs(back.at[0] - middle) < .051, 'on the middle, in whole millimetres');
    assert.equal(r(top.at[2] - 3 - boards[top.board]!.z0), 4, 'the board behind it');
    assert.equal(top.at[1], boards[top.board]!.y1, 'bored from above');
    const floor = design.openFloors ? boards[back.board]!.y0 : boards.find(b => b.role === 'base')!.y1;
    assert.equal(r(back.at[1] - 3 - floor), 4, 'the board under it');
    assert.equal(back.at[2], boards[back.board]!.z1, 'bored from inside the section');
  }
});

test('cable hole · in the back it goes over what stands at the foot of the section', () => {
  const box = sideboard({ secs: [[], [drawer({ h: 20 })], [], [], [], []], h: 100 } as never), plain = place(sideboard({ h: 100 }), BACK(1)).at[1];
  assert.equal(r(place(box, BACK(1)).at[1] - plain), 20);
});

test('cable hole · built with every joint, carcass and back method it is there, and verifyPiece finds nothing', () => {
  let built = 0;
  for (const design of [{ ...createEditorState(S, 'desk'), cableHoles: [TOP(1), BACK(1)] }, { ...createEditorState(S, 'tv-unit'), cableHoles: [TOP(1), BACK(1)] }, sideboard({ cableHoles: [TOP(0), BACK(0), TOP(1), BACK(1)] })])
    for (const base of METHODS.methodsOf('base')) for (const carcass of METHODS.methodsOf('carcass')) for (const joints of METHODS.methodsOf('joints')) for (const back of METHODS.methodsOf('back')) {
      const d = withMethod(withMethod(withMethod(withMethod(design as EditorDesign, 'base', base.key), 'carcass', carcass.key), 'joints', joints.key), 'back', back.key);
      if (methodRefusal(d, 'carcass')) continue;
      const mp = make(d)!, what = `${base.key}, ${carcass.key}, ${joints.key}, ${back.key}`;
      assert.deepEqual(say(mp), [], what);
      assert.equal(mp.holes.filter(h => h.kind === 'cable').length, design.cableHoles!.length, what);
      built++;
    }
  assert.ok(built > 60, `${built} built`);
});

test('cable hole · at every width from 60 to 300 its bore meets no other, with both grommets', () => {
  for (const preset of ['desk', 'tv-unit', 'sideboard'] as const) for (let w = 60; w <= 300; w += 10) for (const id of ['cable-grommet-60', 'cable-grommet-80']) {
    const plain = { ...createEditorState(S, preset, preset === 'sideboard'), w } as EditorState;
    const cableHoles = Array.from({ length: plain.n }, (_, bay) => [TOP(bay), BACK(bay)]).flat();
    const d = { ...plain, construction: { ...plain.construction, hardware: { cableGrommet: id } } } as EditorState;
    const can = cableHoles.filter(hole => !cableHoleProblem(S, d, hole)), mp = make({ ...d, cableHoles: can })!;
    assert.equal(mp.holes.filter(h => h.kind === 'cable').length, can.length);
    assert.deepEqual(mp.findings.filter(f => f.a.kind === 'cable' || f.b?.kind === 'cable'), [], `${preset} ${w} ${id}`);
  }
});

test('cable hole · what stands in the way is said, and what the piece has no board for is not offered', () => {
  const why = (design: EditorDesign, hole: CableHole) => cableHoleProblem(S, design, hole);
  const filled = (items: EditorItem[]) => sideboard({ secs: [items, [], [], [], [], []] } as never);
  const full = filled([drawer({ h: 32.5 }), drawer({ h: 32.5 })]);
  assert.equal(why(full, TOP(0)), 'its drawer is right under it');
  assert.equal(why(full, BACK(0)), 'its drawer is in front of it');
  assert.ok(offersCableHole(S, full, TOP(0)), 'offered all the same: the drawer can go');
  const middle = middles(sideboard())[0]! - 1.8, tall = plinthOf(sideboard()), upright = sideboard({ dividers: [{ i: 0, orientation: 'vertical', x: middle, y0: 0, y1: 75 - tall - 3.6 }] });
  assert.deepEqual([why(upright, TOP(0)), why(upright, BACK(0))], ['its divider is right under it', 'its divider is in front of it']);
  const rail = { ...createEditorState(S), w: 60, h: 200, d: 35, n: 1, secs: [[{ k: 'short', h: 187, front: true }], [], [], [], [], []] } as EditorState;
  assert.ok(why(rail, BACK(0)) === undefined, 'clothes let a cable by');
  const narrow = sideboard({ w: 30 }), stepped = { ...sideboard({ w: 200, h: 200 }), shape: { template: 'sloped', top: [{ x: 0, y: 120 }, { x: 200, y: 200 }] } } as unknown as EditorDesign;
  for (const [what, design, hole] of [['12 cm sections', narrow, TOP(0)], ['a sloped top', stepped, TOP(0)], ['a kitchen unit', createKitchenDesign(S, 'base'), TOP(0)]] as const) {
    assert.ok(why(design, hole), what);
    assert.ok(!offersCableHole(S, design, hole), `${what}: not offered`);
  }
});

test('cable hole · Make lists one grommet for it, pressed in last, and no part is added', () => {
  const plain = { ...createEditorState(S, 'desk'), cableHoles: undefined } as EditorState, both = { ...plain, cableHoles: [TOP(1), BACK(1)] } as EditorState;
  const before = make(plain)!, after = make(both)!;
  assert.deepEqual(after.parts.map(p => [p.name, p.boards.length]), before.parts.map(p => [p.name, p.boards.length]));
  assert.deepEqual(after.buy.filter(b => b.kind === 'cableGrommet').map(b => [b.size, b.qty]), [['60', 2]]);
  const plan = assemblyPlan(after), last = plan.steps.at(-1)!;
  assert.deepEqual([last.stage, last.fixes.length], ['cable-grommets', 2]);
  assert.ok(plan.tools.some(t => /Hole saw/.test(t)) && !plan.tools.some(t => /\b60 mm, and a depth stop/.test(t)), 'cut with a hole saw, not a bit');
  assert.equal(assemblyPlan(before).steps.length, plan.steps.length - 1);
});

test('cable hole · a machine mills it round, the tool inside it; the outline keeps its own', () => {
  const mp = make({ ...createEditorState(S, 'desk') })!, part = mp.parts.find(p => p.name === 'Top')!, program = compilePartProgram(S, mp, part);
  const [round] = program.operations.filter(op => op.kind === 'round');
  assert.ok(round && round.diameterMm === 60 && program.route === 'cnc');
  assert.ok(!program.operations.some(op => op.kind === 'drill' && op.diameterMm === 60));
  const mpr = partProgramToMpr(program).content, cix = partProgramToCix(program).content;
  assert.match(mpr, /\]1[\s\S]*KA[\s\S]*<105 \\Konturfraesen\\[\s\S]*EA="1:0"[\s\S]*EE="1:2"[\s\S]*RK="WRKL"[\s\S]*KM="cable"/);
  assert.match(cix, /NAME=GEO[\s\S]*VALUE="G1"[\s\S]*ARC_EPCE[\s\S]*NAME=ROUT[\s\S]*NAME=THR,VALUE=1[\s\S]*NAME=CRC,VALUE=1/);
  const drawn = partProgramToDxf(program).entities.filter(e => e.layer === 'MILL_ROUND_D60_ZTHRU');
  assert.deepEqual(drawn.map(e => e.kind === 'circle' && [e.x, e.y, e.r]), [[round.uMm, round.vMm, 30]]);
});

/** The design commands on one piece, with what they said and how many undo steps they took. */
function editing(state: EditorState) {
  const said: string[] = [];
  let steps = 0;
  const commands = createDesignCommands(S, () => state, { report: m => { said.push(m); }, checkpoint: () => { steps++; } }, { fittings: undefined, items: S, limits: S.limits });
  return { state, said, commands, steps: () => steps };
}

test('cable hole · set, changed and taken out, one undo step each; refused with the reason and nothing changed', () => {
  const e = editing(sideboard({ secs: [[drawer({ h: 32.5 }), drawer({ h: 32.5 })], [], [], [], [], []] } as never));
  assert.ok(e.commands.setCableHoles(1, ['top']) && e.commands.setCableHoles(1, ['top', 'back']));
  assert.deepEqual(e.state.cableHoles, [TOP(1), BACK(1)]);
  assert.ok(!e.commands.setCableHoles(1, ['back', 'top']), 'nothing to do');
  assert.ok(!e.commands.setCableHoles(0, ['top']));
  assert.equal(e.said.at(-1), 'Section 1 cannot have a cable hole in its top: its drawer is right under it.');
  assert.ok(e.commands.setCableGrommet('cable-grommet-80'));
  assert.deepEqual(make(e.state)!.holes.filter(h => h.kind === 'cable').map(h => h.d), [80, 80]);
  assert.ok(e.commands.setCableHoles(1, []));
  assert.ok(!('cableHoles' in e.state));
  assert.equal(e.steps(), 4);
});

test('cable hole · it goes with its section as sections are split, added and joined', () => {
  const e = editing(sideboard({ w: 240, n: 3, wt: [1, 1, 1, 1, 1, 1], sel: 0, cableHoles: [TOP(1)] }));
  const now = () => [e.state.n, e.state.cableHoles];
  e.commands.splitBay();
  assert.deepEqual(now(), [4, [TOP(2)]], 'a section before it split: it moves on');
  e.state.sel = 2;
  e.commands.splitBay();
  assert.deepEqual(now(), [5, [TOP(2)]], 'split itself: the left half has it');
  const joined = editing(sideboard({ w: 180, n: 2, sel: 0, cableHoles: [TOP(0), TOP(1), BACK(1)] }));
  joined.commands.changeSections(-1);
  assert.deepEqual([joined.state.n, joined.state.cableHoles], [1, [TOP(0), BACK(0)]], 'both sections as one: one in each board');
  assert.deepEqual(carriedCableHoles({ n: 3, cableHoles: [BACK(2)] }, [40, 40, 40], [40, 40, 40], 1.8), [BACK(2)], 'the same sections: nothing moves');
});

const sceneOf = (state: EditorState): EditorScene => ({ wardrobes: [{ id: 1, name: 'Piece 1', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 }) as EditorScene;
/** A scene with the editor's own history over it, so what every edit passes is there (reporting-history.ts). */
function editor(state: EditorState) {
  const model = createEditorModel(S, sceneOf(state)), lost: LostCableHole[] = [];
  const { history } = createReportingHistory(S, model, undefined, undefined, l => { lost.push(...l); });
  const effects = { checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint };
  return { history, said: () => lost.map(cableHoleLost), scene: createSceneCommands(() => model.scene, { studioCtx: S, ...effects }),
    design: createDesignCommands(S, () => model.scene.wardrobes[0]!.state, effects, { fittings: undefined, items: S, limits: S.limits }), state: () => model.scene.wardrobes[0]!.state };
}
const settled = () => new Promise<void>(done => { setImmediate(done); });

test('cable hole · an edit that leaves no room for it takes it out and says why; undo brings both back', async () => {
  const e = editor(sideboard({ h: 50, sel: 1, cableHoles: [TOP(0), TOP(1), BACK(1)] }));
  e.scene.setCabinetSize('w', 160);
  await settled();
  assert.deepEqual([e.state().w, e.state().cableHoles, e.said()], [160, [TOP(0), TOP(1), BACK(1)], []], 'a new size keeps them');
  e.design.addMod('drawer');
  await settled();
  assert.deepEqual(e.said(), [], 'one drawer leaves room over it');
  e.design.addMod('drawer');
  await settled();
  assert.deepEqual(e.state().cableHoles, [TOP(0)]);
  assert.deepEqual(e.said(), ["The cable hole in section 2's top is taken out: its drawer is right under it.", "The cable hole in section 2's back is taken out: its drawer is in front of it."]);
  while (e.state().secs[1]!.length) e.history.undo();
  assert.deepEqual(e.state().cableHoles, [TOP(0), TOP(1), BACK(1)]);
});

test('cable hole · saved with its section and read back; a design saved before has none and saves as it did', () => {
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: S }), { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: S });
  const text = (state: EditorState) => serializeProject(sceneToProject(createProject('p', 'Piece'), sceneOf(state)));
  const project = deserializeProject(text(sideboard({ cableHoles: [TOP(0), TOP(1), BACK(1)] })));
  assert.deepEqual(project.wardrobes[0]!.sections.map(s => s.cableHoles), [['top'], ['top', 'back']]);
  assert.deepEqual(projectToScene(project)!.wardrobes[0]!.state.cableHoles, [TOP(0), TOP(1), BACK(1)]);
  assert.ok(!text(sideboard()).includes('cable'));
  assert.ok(!('cableHoles' in projectToScene(deserializeProject(text(sideboard())))!.wardrobes[0]!.state));
});

test('cable hole · duplicated with the piece, and as a new one has it when the piece is reset', () => {
  const scene = sceneOf(sideboard({ cableHoles: [TOP(1)] })), copy = createSceneCommands(() => scene, { studioCtx: S }).addCabinet(true)!;
  assert.deepEqual(copy.state.cableHoles, [TOP(1)]);
  const { resetCabinetState } = createCabinetStates({ studioCtx: S }), fresh = (preset?: string) => createEditorState(S, preset);
  assert.equal((resetCabinetState(sideboard({ cableHoles: [TOP(1)] }), fresh) as EditorState).cableHoles, undefined);
  assert.deepEqual((resetCabinetState({ ...createEditorState(S, 'desk'), cableHoles: undefined } as EditorState, fresh) as EditorState).cableHoles, [TOP(1)]);
});

test('cable hole · into Sketch and back, the section now where it stands has it', () => {
  const desk = { ...createEditorState(S, 'desk'), cableHoles: [TOP(1), BACK(1)] } as EditorState, cabinet = { id: 1, name: 'Desk 1', x: 0, y: 0, z: 0, angle: 0, state: desk } as EditorCabinet;
  const sketches = createSketchCommands({ active: () => cabinet, checkpoint: () => {}, studioCtx: S }), read = sketches.read();
  assert.ok(read.ok);
  const drawing = drawingFromSketch(read.sketch, { x: 0 }, SKETCH_BOARD, plinthOf(desk));
  assert.deepEqual(recognize(tidyFrame(drawing)).sketch, read.sketch);
  const right = drawing.panels.filter(p => p.axis === 'v').at(-1)!, moved = recognize(tidyFrame(movePanel(drawing, right.id, right.at + 5, 0).drawing));
  assert.deepEqual(sketches.redraw(moved.sketch!), []);
  assert.deepEqual(cabinet.state.cableHoles, [TOP(1), BACK(1)]);
  // A section whose foot is parted still says it: a shelf over two spaces.
  const parted = sideboard({ cableHoles: [TOP(0)], dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: 87.3, y: 30 }, { i: 0, orientation: 'vertical', x: 40, y0: 0, y1: 28 }] });
  const again = createSketchCommands({ active: () => ({ ...cabinet, state: parted }), checkpoint: () => {}, studioCtx: S }).read();
  assert.ok(again.ok && JSON.stringify(again.sketch).split('"cable":["top"]').length === 2);
});

test('cable hole · an agent gives a section one with a step and reads it back where it stands; one that cannot be says why, and one lost is a warning', () => {
  const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
  const build = (steps: object[]) => buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 200, height: 100, depth: 60, steps: [{ do: 'bays', count: 2 }, ...steps] }] }), 'p', { offer: PLATFORM_OFFER });
  const both = build([{ do: 'cable-hole', bay: 2, in: 'both', grommet: 'cable-grommet-80' }]);
  assert.ok(both.ok);
  const [left, right] = both.report.wardrobes[0]!.sections;
  assert.deepEqual([left!.cable, right!.cable!.map(c => [c.in, c.across])], [undefined, [['top', 8], ['back', 8]]]);
  assert.ok(Math.abs(right!.cable![0]!.left - right!.width / 2) < .11 && right!.cable![0]!.behind === 8 && right!.cable![1]!.from === 8);
  const drawers = [1, 2, 3, 4].map(() => ({ do: 'add-fitting', bay: 2, kind: 'drawer' }));
  const refused = build([...drawers, { do: 'cable-hole', bay: 2, in: 'top' }]);
  assert.ok(!refused.ok);
  assert.match(refused.problems[0]!.message, /Section 2 cannot have a cable hole in its top: its drawer is right under it/);
  const lost = build([{ do: 'cable-hole', bay: 2, in: 'top' }, ...drawers]);
  assert.ok(lost.ok);
  assert.deepEqual([lost.report.wardrobes[0]!.sections[1]!.cable, lost.report.wardrobes[0]!.warnings], [undefined, ["The cable hole in section 2's top is taken out: its drawer is right under it."]]);
  const layout = (cable: string[]) => buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 120, height: 75, depth: 50, layout: { fill: 'drawers', count: 3, front: 'open', cable } }] }), 'p', { offer: PLATFORM_OFFER });
  const drawn = layout(['top']);
  assert.ok(drawn.ok);
  assert.equal(drawn.report.wardrobes[0]!.sections[0]!.cable, undefined);
  assert.ok(drawn.report.wardrobes[0]!.warnings.includes("The cable hole in section 1's top is taken out: its drawer is right under it."));
});

test('cable hole · in the 3D view its grommet lies on its board, and is never what a tap meets', () => {
  const desk = createEditorState(S, 'desk'), group = new THREE.Group(), boards = cabinetBoards(S, desk);
  createCabinetAccents({ studioCtx: S }).addCableGrommets(desk, boards, group);
  assert.equal(group.children.length, 1);
  const at = place(desk, TOP(1)).at, box = new THREE.Box3().setFromObject(group);
  assert.ok(Math.abs(box.getCenter(new THREE.Vector3()).x - (at[0] - desk.w / 2)) < .01 && box.min.y >= desk.h - .01 && box.max.y < desk.h + .5);
  const ray = new THREE.Raycaster(new THREE.Vector3(at[0] - desk.w / 2, 200, at[2] - desk.d / 2), new THREE.Vector3(0, -1, 0));
  assert.deepEqual(ray.intersectObject(group, true), []);
  assert.equal(placePieces(S, alone(desk)).length, 1);
});
