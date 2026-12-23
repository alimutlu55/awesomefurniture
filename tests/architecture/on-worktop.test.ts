import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { type EditorCabinet, type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { applyFix, type FixPorts } from '../../src/checks/application/engine-fixes';
import { buildModel } from '../../src/checks/domain/build-model';
import { engineBlockers } from '../../src/checks/domain/release-blockers';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { drawingInputOf as input } from '../../src/layout/application/scene-input';
import { footprintOn, hasBoardRound, onWorktop, shortEdges, worktopStand, worktopsOf } from '../../src/layout/domain/kitchen/on-worktop';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createEditorModel } from '../../src/ideas/application/projects/session-start.js';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
import { createWorktopSettling, worktopSettled } from '../../src/layout/application/projects/worktop-settling';
import { kitchenAlong } from '../../src/furniture/domain/kitchen/kitchen-runs';
import { kitchenUnit, isWorktopFixture } from '../../src/design/domain/kitchen/kitchen-units';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

/**
 * A sink or hob stands on a worktop with board all round it, and stays with it: put there when it is added, kept there
 * when it is moved or when the cabinet under it is changed, and named by Design check where an old project has it off one.
 */
const studioCtx = PLATFORM_STUDIO;

function kitchen(keys: readonly string[] = [], room = false) {
  const scene: EditorScene = { ...startingScene(), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
  if (room) scene.studio = rectangleStudio(500, 400); else delete scene.studio;
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx, checkpoint: () => { steps++; }, report: message => { said.push(message); } });
  const add = (key: string, beside = true) => commands.addKitchenUnit(key, { beside })!;
  const units = keys.map((key, k) => add(key, k > 0));
  return { scene, commands, said, add, units, steps: () => steps, tops: () => worktopsOf(studioCtx, scene.wardrobes) };
}
const stands = (k: ReturnType<typeof kitchen>, piece: EditorCabinet) => worktopStand(k.tops(), piece);
const under = (piece: EditorCabinet, cabinet: EditorCabinet) => Math.abs(piece.x - cabinet.x) < .01;

test('the rule: the whole rim on one worktop, level with it, with board on every side', () => {
  const k = kitchen(['base', 'base']), [a] = k.units as [EditorCabinet], sink = k.add('sink-top');
  assert.ok(hasBoardRound(stands(k, sink)));
  const past = stands(k, { ...sink, x: a.x - 30 });
  assert.equal(Math.round(past.board.left), -40, 'how far it hangs past the end');
  assert.deepEqual(shortEdges(past), ['left']);
  assert.ok(!onWorktop(past));
  assert.ok(!onWorktop(stands(k, { ...sink, y: sink.y + 5 })), 'over the worktop is not on it');
  assert.equal(stands(k, { ...sink, x: a.x - 300 }).top, null);
  assert.ok(onWorktop(stands(k, { ...sink, x: a.x + 10 })) && !hasBoardRound(stands(k, { ...sink, x: a.x + 10 })), 'at the very end it is on it, with no board beside it');
});

test('a sink belongs to the kitchen under it, wherever it stands in the worktop\'s depth', () => {
  const k = kitchen(['base', 'base']), [a] = k.units as [EditorCabinet], sink = k.add('sink-top');
  const ids = (from: EditorCabinet) => kitchenAlong(k.scene.wardrobes, from).map(unit => unit.id);
  assert.deepEqual(ids(a), k.scene.wardrobes.map(unit => unit.id), 'read from a cabinet');
  assert.deepEqual(ids(sink), k.scene.wardrobes.map(unit => unit.id), 'read from the sink');
});

test('a new sink goes over the cabinet with room behind doors, a hob over the drawers, with worktop between', () => {
  const k = kitchen(['base', 'drawers', 'base', 'drawers', 'drawers']), [, , doors] = k.units as EditorCabinet[];
  const sink = k.add('sink-top'), hob = k.add('hob-top');
  assert.ok(under(sink, doors!), 'in the middle of the cabinet it can stand over the middle of');
  assert.ok(!under(hob, doors!));
  for (const one of [sink, hob]) assert.ok(hasBoardRound(stands(k, one)), one.name);
  const [top] = k.tops(), s = footprintOn(top!, sink), h = footprintOn(top!, hob), gap = Math.max(h.s0 - s.s1, s.s0 - h.s1);
  assert.ok(gap >= 20, `${gap} cm of worktop between them`);
  assert.deepEqual(k.said, []);
});

test('where no worktop has room, a base cabinet comes with it in the same step and is named', () => {
  for (const key of ['sink-top', 'hob-top'] as const) for (const room of [false, true]) {
    const k = kitchen([], room), sink = k.add(key, false);
    assert.equal(k.scene.wardrobes.length, 2, key);
    assert.equal(k.steps(), 1, 'one undo step');
    assert.equal(k.scene.activeWardrobe, sink.id);
    const [cabinet] = k.scene.wardrobes as [EditorCabinet];
    assert.equal(cabinet.state.unit, 'base');
    assert.ok(hasBoardRound(stands(k, sink)) && under(sink, cabinet));
    assert.deepEqual(k.said, [`The ${kitchenUnit(key).name.toLowerCase()} needs a worktop: a ${key === 'sink-top' ? 90 : 70} cm base cabinet was added under it.`]);
  }
});

test('the cabinet that comes joins the run it is added to, under one worktop', () => {
  const k = kitchen(['base']), [base] = k.units as [EditorCabinet];
  k.commands.setCabinetSize('h', 90, false, base);
  k.add('hob-top');
  assert.equal(k.scene.wardrobes.length, 3, 'a 60 cm hob does not fit a 60 cm worktop with board beside it');
  assert.equal(k.tops().length, 1, 'one worktop over both cabinets');
  assert.ok(k.scene.wardrobes.filter(piece => isWorktopFixture(piece.state)).every(piece => hasBoardRound(stands(k, piece))));
});

test('a copy of a sink stands on the worktop beside it, or brings its cabinet', () => {
  const k = kitchen(['base', 'base', 'base', 'base']), sink = k.add('sink-top');
  const copy = k.commands.duplicateKitchenUnit(sink.id)!;
  assert.ok(hasBoardRound(stands(k, copy)) && Math.abs(copy.x - sink.x) >= 83);
  assert.equal(k.scene.wardrobes.length, 6);
  k.commands.duplicateKitchenUnit(sink.id);
  assert.equal(k.scene.wardrobes.length, 8, 'no room left: a cabinet comes with the third');
  assert.ok(k.scene.wardrobes.filter(piece => isWorktopFixture(piece.state)).every(piece => hasBoardRound(stands(k, piece))));
});

test('moved, it slides along the worktop and stops at its end; dragged off, it stays at the nearest place on one', () => {
  const k = kitchen(['base', 'base', 'base']), sink = k.add('sink-top'), [first] = k.units as [EditorCabinet];
  const drag = (to: { x?: number; z?: number }) => { k.commands.previewTranslation(sink.id, { x: to.x ?? sink.x, y: sink.y, z: to.z ?? sink.z }); return sink; };
  assert.equal(drag({ x: first.x + 40 }).x, first.x + 40);
  assert.equal(drag({ x: first.x - 200 }).x, first.x - 30 + 3 + 40, 'the end of the worktop, with its board');
  assert.ok(hasBoardRound(stands(k, drag({ x: 400, z: 300 }))));
  assert.equal(sink.x, first.x + 150 - 43);
  assert.equal(sink.y, 90);
});

test('a hob is not moved into a sink, a tall cabinet or off to the floor', () => {
  const k = kitchen(['base', 'base', 'base', 'base']), sink = k.add('sink-top'), hob = k.add('hob-top');
  k.commands.commitCabinetMove(hob, { x: sink.x + 5, y: hob.y, z: hob.z, angle: hob.angle });
  assert.ok(Math.abs(hob.x - sink.x) >= 73 - .01 && hasBoardRound(stands(k, hob)));
  k.commands.setCabinetPose('x', 9000, hob);
  assert.ok(hasBoardRound(stands(k, hob)), 'a typed place too');
});

test('from one worktop to another it takes that one\'s height and faces its way', () => {
  const k = kitchen(['base', 'base']), sink = k.add('sink-top'), island = k.add('base', false), side = k.add('base');
  for (const [unit, x] of [[island, -30], [side, 30]] as const) Object.assign(unit, { x, z: 300, angle: 180, state: { ...unit.state, h: 95 } });
  k.commands.previewTranslation(sink.id, { x: 0, y: sink.y, z: 300 });
  assert.deepEqual([sink.y, sink.angle], [99, 180]);
  assert.ok(hasBoardRound(stands(k, sink)));
});

test('turned, it stays with board all round; made too large for its worktop, it is refused with the reason', () => {
  const k = kitchen(['base', 'base']), sink = k.add('sink-top');
  assert.ok(k.commands.setCabinetPose('angle', 180, sink));
  assert.ok(hasBoardRound(stands(k, sink)) && sink.angle === 180);
  k.commands.setCabinetPose('angle', 45, sink);
  assert.ok(hasBoardRound(stands(k, sink)));
  assert.ok(k.commands.setCabinetSize('w', 110, true, sink));
  assert.ok(!k.commands.setCabinetSize('w', 130, true, sink));
  assert.equal(k.said.at(-1), 'No worktop has room for a sink of that size.');
});

/** An edit of the kitchen, then what the editor and a design spec both do after every edit. */
const { settleOnWorktops } = createWorktopSettling({ studioCtx });
function edited(k: ReturnType<typeof kitchen>, edit: () => unknown) {
  const before = structuredClone(k.scene);
  assert.notEqual(edit(), false, 'the edit is taken');
  return settleOnWorktops(before, k.scene).map(one => [one.how, worktopSettled(one)]);
}

test('the cabinet under it takes it along: moved, turned, made higher, lower or deeper', () => {
  const alone = () => { const k = kitchen(['base']), [base] = k.units as [EditorCabinet]; k.commands.setCabinetSize('w', 90, false, base); return { k, base, sink: k.add('sink-top') }; };
  for (const change of [
    (k: ReturnType<typeof kitchen>, base: EditorCabinet) => k.commands.commitCabinetMove(base, { x: 120, z: 80, angle: 0 }),
    (k: ReturnType<typeof kitchen>, base: EditorCabinet) => k.commands.commitCabinetTurn(base, 90),
    (k: ReturnType<typeof kitchen>, base: EditorCabinet) => k.commands.setCabinetSize('h', 95, true, base),
    (k: ReturnType<typeof kitchen>, base: EditorCabinet) => k.commands.setCabinetSize('h', 75, true, base),
    (k: ReturnType<typeof kitchen>, base: EditorCabinet) => k.commands.setCabinetSize('d', 70, true, base),
  ]) {
    const { k, base, sink } = alone(), at = () => { const [top] = k.tops(); return footprintOn(top!, sink); }, was = at();
    assert.deepEqual(edited(k, () => change(k, base)).filter(([how]) => how !== 'carried'), []);
    assert.ok(hasBoardRound(stands(k, sink)), change.toString());
    for (const side of ['s0', 's1', 't0', 't1'] as const) assert.ok(Math.abs(at()[side] - was[side]) < .01, 'at the same place on its worktop');
  }
});

test('where the worktop no longer holds it, it goes to the nearest place that does, and says so where that is another cabinet', () => {
  const k = kitchen(['base', 'base', 'base', 'base']), [first] = k.units as EditorCabinet[], hob = k.add('hob-top');
  k.commands.commitCabinetMove(hob, { x: first!.x, z: hob.z, angle: 0 });
  assert.deepEqual(edited(k, () => k.commands.removeCabinet(first!.id)), [['moved', 'The hob moved to the nearest place on a worktop.']]);
  assert.ok(hasBoardRound(stands(k, hob)));
});

test('where no worktop holds it any more it is taken out with it, and the message says so', () => {
  for (const change of [(k: ReturnType<typeof kitchen>, id: number) => k.commands.removeCabinet(id), (k: ReturnType<typeof kitchen>, id: number) => k.commands.setCabinetSize('w', 60, true, k.scene.wardrobes.find(w => w.id === id))]) {
    const k = kitchen(), sink = k.add('sink-top', false), [base] = k.scene.wardrobes as [EditorCabinet];
    assert.deepEqual(edited(k, () => change(k, base.id)), [['removed', 'The sink is taken out: no worktop has room for it any more.']]);
    assert.ok(!k.scene.wardrobes.includes(sink) && k.scene.activeWardrobe !== sink.id);
  }
});

test('one that already stood off a worktop in an old project is left where it is by an edit of something else', () => {
  const k = kitchen(['base', 'base']), sink = k.add('sink-top');
  Object.assign(sink, { x: 300 });
  assert.deepEqual(edited(k, () => k.commands.setCabinetSize('h', 80, true, k.units[0])), []);
  assert.equal(sink.x, 300);
});

/** The kitchen with the editor's own way in for edits over it (editor-edits.ts): what every edit passes is there. */
function editor(keys: readonly string[]) {
  const model = createEditorModel(studioCtx, kitchen(keys).scene), said: string[] = [];
  const { history } = createEditorEdits(studioCtx, model, { followed: words => { said.push(...words); } });
  const commands = createSceneCommands(() => model.scene, { studioCtx, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint });
  return { model, history, commands, said, settled: () => new Promise<void>(done => { setImmediate(done); }) };
}

test('undone, an edit gives back the sink with its cabinet, and an added sink goes with the cabinet it brought', async () => {
  const e = editor([]), units = () => e.model.scene.wardrobes.map(w => [w.state.unit, w.x, w.y]);
  const sink = e.commands.addKitchenUnit('sink-top', { beside: false })!;
  await e.settled();
  const stood = units();
  assert.equal(stood.length, 2);
  e.commands.removeCabinet(e.model.scene.wardrobes[0]!.id);
  await e.settled();
  assert.deepEqual([units(), e.said], [[], ['The sink is taken out: no worktop has room for it any more.']]);
  e.history.undo();
  assert.deepEqual(units(), stood);
  e.commands.commitCabinetMove(e.model.scene.wardrobes[0]!, { x: 150, z: 20, angle: 0 });
  await e.settled();
  assert.ok(Math.abs(e.model.scene.wardrobes[1]!.x - 150) < .01, 'moved together');
  e.history.undo();
  assert.deepEqual(units(), stood);
  e.history.undo();
  assert.deepEqual([units(), sink.name], [[], 'Sink 1']);
});

/** What Design check says of the sinks and hobs, and its first fix applied as the panel applies it. */
const found = (k: ReturnType<typeof kitchen>) => evaluate(studioCtx, buildModel(studioCtx, input(k.scene))).findings.filter(f => f.id.includes('worktop'));
const fix = (k: ReturnType<typeof kitchen>) => applyFix(found(k)[0]!.fixes[0]!.action, { scene: () => k.scene, select: id => { k.scene.activeWardrobe = id; },
  moveOntoWorktop: id => k.commands.moveOntoWorktop(id), putCabinetUnder: id => k.commands.putCabinetUnder(id) } as FixPorts);

test('while its cabinet is dragged a sink is drawn where it is settled when the cabinet is let go', () => {
  const k = kitchen(), sink = k.add('sink-top', false), cabinet = k.scene.wardrobes.find(unit => unit !== sink)!, other = k.add('drawers');
  const { riding } = createWorktopSettling({ studioCtx }), before = structuredClone(k.scene);
  assert.deepEqual(riding(k.scene, other.id)(other), [], 'another piece takes nothing along');
  const at = riding(k.scene, cabinet.id);
  Object.assign(cabinet, { x: cabinet.x + 40, z: cabinet.z + 230, angle: 90 });
  const drawn = at(cabinet);
  assert.ok(Math.abs(sink.x - cabinet.x) > 30, 'the design itself is unchanged while it is held');
  settleOnWorktops(before, k.scene);
  assert.deepEqual(drawn, [{ id: sink.id, pose: { x: sink.x, y: sink.y, z: sink.z, angle: sink.angle } }]);
});

test('Design check blocks a sink off its worktop, holds the drawings, and one tap moves it onto it', () => {
  const k = kitchen(['base', 'base']), sink = k.add('sink-top'), [first] = k.units as [EditorCabinet];
  assert.deepEqual(found(k), []);
  // As wide as one cabinet holds, so where it hangs past the end is all that is wrong with it.
  sink.state.w = 50;
  sink.x = first.x - 15;
  assert.deepEqual(found(k).map(f => [f.severity, f.title, f.fixes[0]!.label]), [['blocking', 'K3: the sink hangs 10 cm past the end of the worktop', 'Move it onto the worktop']]);
  assert.deepEqual(engineBlockers(studioCtx, input(k.scene)).map(f => f.message).filter(message => /the sink/.test(message)), ['K3: the sink hangs 10 cm past the end of the worktop']);
  const steps = k.steps();
  assert.ok(fix(k));
  assert.equal(k.steps(), steps + 1);
  assert.deepEqual(found(k), []);
  sink.y += 8;
  assert.deepEqual(found(k).map(f => f.title), ['K3: the sink stands 8 cm over its worktop']);
});

test('Design check puts a cabinet under a sink that has no worktop to go to, right where it is', () => {
  const k = kitchen(['base', 'base']), sink = k.add('sink-top');
  for (const base of k.units) k.commands.removeCabinet(base.id);
  const at = sink.x;
  assert.deepEqual(found(k).map(f => [f.severity, f.title, f.fixes[0]!.label]), [['blocking', 'K3: the sink stands on no worktop', 'Put a cabinet under it']]);
  assert.ok(fix(k));
  assert.deepEqual(found(k), []);
  assert.deepEqual([k.scene.wardrobes.map(w => w.state.unit), sink.x, k.scene.activeWardrobe], [['base', 'sink-top'], at, sink.id]);
});

test('a strip of worktop too thin to hold is a warning, not a blocker: old kitchens have their sinks at the back edge', () => {
  const k = kitchen(['base', 'base']), sink = k.add('sink-top'), [top] = k.tops();
  sink.z = top!.z - top!.depth / 2 + sink.state.d / 2 + 1;
  assert.deepEqual(found(k).map(f => [f.severity, f.title]), [['warning', 'K3: the sink has only 1 cm of worktop behind it']]);
});

const { parseDesignSpec } = createDesignSpecCodec({ studioCtx });
const built = (kitchenUnits: readonly object[], extra: object = {}, options: object = {}) =>
  buildFromSpec(parseDesignSpec({ specVersion: 1, room: { width: 500, depth: 400 }, kitchen: kitchenUnits, ...extra }), 't', { offer: createSpecOffer(studioCtx), ...options });
function sceneOf(result: ReturnType<typeof built>): EditorScene {
  assert.ok(result.ok, JSON.stringify(result));
  return createEditorMapper({ studioCtx }).projectToScene(result.project)!;
}
const allOn = (scene: EditorScene) => scene.wardrobes.filter(w => isWorktopFixture(w.state)).map(w => hasBoardRound(worktopStand(worktopsOf(studioCtx, scene.wardrobes), w)));

test('a spec\'s sink and hob with no place go on the worktop, once the whole kitchen stands', () => {
  const plain = built([{ unit: 'base', against: 1, from: 0 }, { unit: 'drawers' }, { unit: 'sink-top' }, { unit: 'hob-top' }, { unit: 'hood' }]), scene = sceneOf(plain);
  assert.deepEqual(allOn(scene), [true, true]);
  const hob = scene.wardrobes.find(w => w.state.unit === 'hob-top')!, hood = scene.wardrobes.at(-1)!;
  assert.ok(hood.state.unit === 'upper' && Math.abs(hood.x - hob.x) < 40, 'the hood hangs over the hob');
  // The sink named before the cabinets that hold it: no cabinet of its own is brought.
  const early = sceneOf(built([{ unit: 'sink-top' }, { unit: 'base', against: 1, from: 0 }, { unit: 'base' }]));
  assert.deepEqual([early.wardrobes.map(w => w.state.unit), allOn(early)], [['sink-top', 'base', 'base'], [true]], 'listed as the spec lists them');
});

test('a spec\'s sink with no worktop anywhere brings its cabinet, and the report says so', () => {
  const alone = built([{ unit: 'sink-top', width: 100 }]), scene = sceneOf(alone);
  assert.deepEqual([scene.wardrobes.map(w => [w.state.unit, w.state.w]), allOn(scene)], [[['base', 110], ['sink-top', 100]], [true]]);
  assert.ok(alone.ok && alone.report.wardrobes[1]!.warnings.includes('The sink needs a worktop: a 110 cm base cabinet was added under it.'));
});

test('a place off the worktop is refused at its path with the nearest that works, which then builds', () => {
  const run = [{ unit: 'base', against: 1, from: 50 }, { unit: 'base' }], sink = (place: object) => built([...run, { unit: 'sink-top', ...place }]);
  const refused = sink({ against: 1, from: 120 });
  assert.ok(!refused.ok);
  assert.deepEqual(refused.problems, [{ path: 'kitchen[2].from', message: 'The sink would not be on a worktop there, with worktop all round it: the nearest "from" on wall 1 is 115, 50 cm wide.' }]);
  const works = sink({ against: 1, from: 115, width: 50 });
  assert.deepEqual(allOn(sceneOf(works)), [true]);
  assert.ok(works.ok && works.report.wardrobes[2]!.from === 115 && works.report.wardrobes[2]!.against === 1, 'read back in the numbers it was given');
  const place = sink({ place: { x: 0, z: 150 } });
  assert.ok(!place.ok && place.problems[0]!.path === 'kitchen[2].place');
  const [, x, z, width] = /"x": ([-\d.]+), "z": ([-\d.]+).*, (\d+) cm wide/.exec(place.problems[0]!.message)!;
  assert.deepEqual(allOn(sceneOf(sink({ place: { x: Number(x), z: Number(z) }, width: Number(width) }))), [true]);
  assert.ok(!sink({ against: 3, from: 10 }).ok, 'no worktop on that wall');
  assert.deepEqual(allOn(sceneOf(sink({ against: 1 }))), [true]);
});

test('a design given before opens with its sink where it was, and Design check names it', () => {
  const opened = built([{ unit: 'base', against: 1, from: 0 }, { unit: 'sink-top', against: 1, from: 40 }], {}, { opening: true }), scene = sceneOf(opened);
  assert.equal(scene.wardrobes.length, 2);
  assert.deepEqual(allOn(scene), [false]);
});

test('an agent\'s change of a cabinet takes the sink along, and its own move is held to the worktop', () => {
  const onto = sceneOf(built([{ unit: 'base', against: 1, from: 0, width: 90 }, { unit: 'sink-top' }]));
  const change = (edit: object[], kitchenUnits: object[] = []) => buildFromSpec(parseDesignSpec({ specVersion: 1, edit, kitchen: kitchenUnits }), 't', { offer: createSpecOffer(studioCtx), onto });
  const moved = sceneOf(change([{ piece: 1, against: 1, from: 200, height: 80 }]));
  assert.deepEqual([allOn(moved), Math.round(moved.wardrobes[1]!.x - moved.wardrobes[0]!.x), moved.wardrobes[1]!.y], [[true], 0, 84]);
  assert.deepEqual(sceneOf(change([{ piece: 1, remove: true }])).wardrobes.length, 0);
  const off = change([{ piece: 2, against: 1, from: 300 }]);
  assert.ok(!off.ok && off.problems[0]!.path === 'edit[0].from' && /nearest "from" on wall 1 is 7/.test(off.problems[0]!.message), JSON.stringify(off));
  // Judged once the cabinet added in the same change stands.
  assert.deepEqual(allOn(sceneOf(change([{ piece: 2, against: 1, from: 305 }], [{ unit: 'base', against: 1, from: 300, width: 90 }]))), [true]);
});
