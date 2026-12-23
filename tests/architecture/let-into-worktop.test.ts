import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partActions } from '../../src/assistants/app/agent-actions';
import { createMisfit } from '../../src/build/application/projects/misfit';
import { createOfferedFixes } from '../../src/checks/application/offered-fixes';
import { buildModel } from '../../src/checks/domain/build-model';
import { engineBlockers } from '../../src/checks/domain/release-blockers';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { createSeveralCommands } from '../../src/editor/application/commands/several-commands';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
import type { EditorCabinet, EditorScene } from '../../src/editing/application/projects/editor-scene';
import { startingScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorModel } from '../../src/ideas/application/projects/session-start.js';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { hasBoardRound, worktopStand, worktopsOf } from '../../src/layout/domain/kitchen/on-worktop';
import { bodySeenFrom, worktopCutouts } from '../../src/layout/domain/kitchen/worktop-cutouts';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { fixAsActions } from '../../src/spec/application/fix-actions';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

/**
 * What is let into a worktop is solid under it: a sink's bowl and a hob's body stand in the cabinet below, and no part of
 * that cabinet stands in them. An edit that would is put back with the reason, whichever of the two it changes; a new sink
 * is as wide as its cabinet holds; an old design with such a clash opens, and Design check names it.
 */
const studioCtx = PLATFORM_STUDIO, { newMisfit, roomUnder } = createMisfit({ studioCtx });
type Items = EditorCabinet['state']['secs'];
const fill = (k: string, h: number) => ({ k, h, div: null }) as Items[number][number];
const EMPTY = fill('void', 74);

/** A kitchen with the editor's own history over it: every edit passes the gate, as in the app. `widths`: its cabinets. */
function editor(widths: readonly number[], unit = 'base') {
  const scene: EditorScene = { ...startingScene(), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  delete scene.studio;
  const first = createSceneCommands(() => scene, { studioCtx });
  for (const [k, w] of widths.entries()) {
    const cabinet = first.addKitchenUnit(unit, { beside: k > 0 })!, before = scene.wardrobes[k - 1];
    first.setCabinetSize('w', w, false, cabinet);
    Object.assign(cabinet, { x: before ? before.x + (before.state.w + w) / 2 : 0 });
  }
  const model = createEditorModel(studioCtx, scene), refused: string[] = [], said: string[] = [];
  const { history } = createEditorEdits(studioCtx, model, { refused: misfit => { refused.push(misfit.what); }, followed: words => { said.push(...words); } });
  const commands = createSceneCommands(() => model.scene, { studioCtx, roomUnder, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint, report: message => said.push(message) });
  const pieces = (key: EditorCabinet['state']['unit']) => model.scene.wardrobes.filter(piece => piece.state.unit === key);
  return { model, commands, refused, said, pieces, undo: () => history.undo(),
    /** One edit, then what the editor does once it is done. */
    async edit(change: () => unknown) { change(); await new Promise<void>(done => { setImmediate(done); }); },
    /** One edit of what is in a cabinet. */
    inside(cabinet: () => EditorCabinet, change: (state: EditorCabinet['state']) => void) { return this.edit(() => { history.checkpoint(model.snapshot()); change(cabinet().state); }); } };
}
/** A 90 cm cabinet with a sink on it, as Add puts one there. */
async function withSink(widths: readonly number[] = [90]) {
  const e = editor(widths);
  await e.edit(() => e.commands.addKitchenUnit('sink-top'));
  assert.deepEqual([e.refused, e.pieces('sink-top').length], [[], 1]);
  return e;
}
const stands = (e: Awaited<ReturnType<typeof withSink>>) => hasBoardRound(worktopStand(worktopsOf(studioCtx, e.model.scene.wardrobes), e.pieces('sink-top')[0]!));

test('a part put into the bowl of a sink is refused, whatever part it is, and the reason names both', async () => {
  const cases: Record<string, readonly [(state: EditorCabinet['state']) => void, RegExp]> = {
    'a partition': [state => { state.n = 2; state.secs = [[EMPTY], [structuredClone(EMPTY)]]; }, /^partition stands 18 mm into the sink's bowl$/],
    'a divider in the bay': [state => { state.dividers = [{ i: 0, orientation: 'vertical', x: 43, y0: 0, y1: 74 }]; }, /^divider stands 18 mm into the sink's bowl$/],
    'a shelf right under the worktop': [state => { state.secs = [[fill('shelf', 65), fill('void', 9)]]; }, /^shelf stands \d+ mm into the sink's bowl$/],
    'an oven': [state => { state.secs = [[fill('oven', 74)]]; }, /^oven stands \d+ mm into the sink's bowl$/],
  };
  for (const [what, [change, why]] of Object.entries(cases)) {
    const e = await withSink(), before = JSON.stringify(e.pieces('base')[0]!.state.secs);
    await e.inside(() => e.pieces('base')[0]!, change);
    assert.equal(e.refused.length, 1, what + ' ' + JSON.stringify(e.pieces('base')[0]!.state.secs));
    assert.match(e.refused[0]!, why, what);
    assert.equal(JSON.stringify(e.pieces('base')[0]!.state.secs), before, what + ': the design is as it was');
  }
});

test('a drawer that opens under the bowl is stopped by it, and the reason says by what', async () => {
  const e = editor([60, 60], 'drawers'), scene = e.model.scene;
  createSceneCommands(() => scene, { studioCtx }).addKitchenUnit('sink-top', { size: { w: 50 } });
  assert.match(newMisfit(null, scene)!.what, /^drawer front opens only [\d.]+ of 370 mm: the sink's bowl is in its way$/);
});

test('what stays clear of the bowl is not refused: a shelf below it, or the same partition with no sink', async () => {
  const low = await withSink();
  await low.inside(() => low.pieces('base')[0]!, state => { state.secs = [[fill('shelf', 30), fill('void', 44)]]; });
  assert.deepEqual(low.refused, []);
  assert.equal(low.pieces('base')[0]!.state.secs[0]!.length, 2);
  const bare = editor([90]);
  await bare.inside(() => bare.pieces('base')[0]!, state => { state.n = 2; state.secs = [[EMPTY], [structuredClone(EMPTY)]]; });
  assert.deepEqual([bare.refused, bare.pieces('base')[0]!.state.n], [[], 2]);
});

test('a new sink is as wide as the cabinet it goes over holds, and stands over the widest first', async () => {
  for (const [widths, wide] of [[[90], 80], [[60, 60, 60], 60], [[60, 60], 50], [[60, 80, 60], 80], [[45, 45, 45], 45]] as const) {
    const e = await withSink(widths);
    assert.deepEqual([e.pieces('sink-top')[0]!.state.w, e.pieces('base').length, stands(e)], [wide, widths.length, true], widths.join(' + '));
  }
});

test('a new sink goes past a divided cabinet, and brings its own where every cabinet is full', async () => {
  const e = editor([90, 60, 60]);
  await e.inside(() => e.pieces('base')[0]!, state => { state.n = 2; state.secs = [[EMPTY], [structuredClone(EMPTY)]]; });
  await e.edit(() => e.commands.addKitchenUnit('sink-top'));
  assert.deepEqual([e.refused, e.pieces('sink-top')[0]!.x, e.pieces('sink-top')[0]!.state.w], [[], e.pieces('base')[1]!.x, 60]);
  const drawers = editor([60, 60], 'drawers');
  await drawers.edit(() => drawers.commands.addKitchenUnit('sink-top'));
  assert.deepEqual([drawers.refused, drawers.pieces('base').map(piece => piece.state.w), drawers.pieces('sink-top').length], [[], [60, 60, 90], 1]);
  assert.deepEqual(drawers.said, ['No worktop here has room for the sink: a 90 cm base cabinet was added under it.']);
});

test('what is wrong with a cabinet anyway takes no room from a sink', async () => {
  const e = editor([90]);
  e.pieces('base')[0]!.state.dividers = [20, 21].map(y => ({ i: 0, orientation: 'horizontal' as const, y, x0: 0, x1: 86.4 }));
  assert.match(newMisfit(null, e.model.scene)!.what, /^shelf stands \d+ mm into /);
  await e.edit(() => e.commands.addKitchenUnit('sink-top'));
  assert.deepEqual([e.refused, e.pieces('base').length, e.pieces('sink-top')[0]!.state.w], [[], 1, 80]);
});

test('a sink copied with others goes where the bowl has room, as a new one does', () => {
  const e = editor([90, 45]), scene = e.model.scene;
  createSceneCommands(() => scene, { studioCtx, roomUnder }).addKitchenUnit('sink-top', { size: { w: 50 } });
  const copied = createSeveralCommands({ studioCtx }).duplicatePieces(scene, [scene.wardrobes.at(-1)!.id]);
  assert.ok(copied.ok, JSON.stringify(copied));
  assert.equal(copied.scene.wardrobes.filter(piece => piece.state.unit === 'sink-top').length, 2);
  assert.equal(newMisfit(scene, copied.scene), null);
});

test('a sink dragged to where its bowl has no room lands on the nearest cabinet that has, else goes back with the reason', async () => {
  const e = await withSink([90, 60, 90]), sink = () => e.pieces('sink-top')[0]!, [first, , last] = e.pieces('base').map(piece => piece.x) as [number, number, number];
  await e.edit(() => e.commands.commitCabinetMove(sink(), { x: last, z: sink().z, angle: 0 }));
  assert.deepEqual([e.refused, sink().x], [[], last]);
  await e.edit(() => e.commands.commitCabinetMove(sink(), { x: first + 40, z: sink().z, angle: 0 }));
  assert.deepEqual([e.refused, Math.round(sink().x)], [[], Math.round(first)], 'over the side of a cabinet is no place for it');
  const only = await withSink([90, 60]), at = only.pieces('sink-top')[0]!.x;
  await only.inside(() => only.pieces('base')[1]!, state => { state.secs = [[fill('oven', 74)]]; });
  await only.edit(() => only.commands.commitCabinetMove(only.pieces('sink-top')[0]!, { x: only.pieces('base')[1]!.x, z: sink().z, angle: 0 }));
  assert.equal(only.pieces('sink-top')[0]!.x, at, 'it stays over the cabinet that holds it');
});

test('a sink made wider than its cabinet is refused by the cabinet\'s sides', async () => {
  const e = await withSink([60, 60, 60]);
  await e.edit(() => e.commands.setCabinetSize('w', 100, true, e.pieces('sink-top')[0]!));
  assert.match(e.refused[0]!, /^side stands 18 mm into the sink's bowl$/);
  assert.equal(e.pieces('sink-top')[0]!.state.w, 60);
});

test('with its cabinet taken out, a sink goes to the nearest cabinet that holds it, narrower if that needs it, and out only where none does', async () => {
  const moves = await withSink([60, 90, 60, 90]), [, second, , last] = moves.pieces('base');
  assert.equal(moves.pieces('sink-top')[0]!.x, last!.x);
  await moves.edit(() => moves.commands.removeCabinet(last!.id));
  assert.deepEqual([moves.refused, moves.pieces('sink-top')[0]!.x, moves.said], [[], second!.x, ['The sink moved to the nearest place on a worktop.']]);
  const narrow = await withSink([60, 60, 90]);
  await narrow.edit(() => narrow.commands.removeCabinet(narrow.pieces('base')[2]!.id));
  assert.deepEqual([narrow.refused, narrow.pieces('sink-top').map(piece => piece.state.w), stands(narrow)], [[], [50], true]);
  assert.deepEqual(narrow.said, ['The sink moved to the nearest place on a worktop, and is now 50 cm wide, to fit the cabinet under it.']);
  const goes = await withSink([60, 60, 90]);
  await goes.edit(() => goes.model.scene.wardrobes.slice(0, 2).forEach(piece => { piece.state.secs = [[fill('oven', 74)]]; }));
  await goes.edit(() => goes.commands.removeCabinet(goes.pieces('base')[2]!.id));
  assert.deepEqual([goes.refused, goes.pieces('sink-top').length, goes.pieces('base').length, goes.said], [[], 0, 2, ['The sink is taken out: no worktop has room for it any more.']]);
});

test('an edit that leaves the bowl no room is refused, and takes no sink out that its cabinet can carry still', async () => {
  // With an end panel closing the run too: that one is part of the worktop, and no piece of the design.
  for (const panel of [0, 1.8]) {
    const e = editor([60, 60, 60], 'bins'), [first, second, third] = e.pieces('base') as [EditorCabinet, EditorCabinet, EditorCabinet];
    for (const piece of [first, third]) piece.state.secs = [[fill('oven', 74)]];
    third.state.rightPanelThickness = panel;
    createSceneCommands(() => e.model.scene, { studioCtx }).addKitchenUnit('sink-top', { size: { w: 50 } });
    e.pieces('sink-top')[0]!.x = second.x + 4;
    assert.equal(newMisfit(null, e.model.scene), null, 'its cabinet has room for it as it stands');
    await e.edit(() => e.commands.setCabinetSize('h', second.state.h - 10, true, second));
    assert.deepEqual([e.refused, e.pieces('sink-top').length], [["lid over the bins stands 12 mm into the sink's bowl"], 1]);
    // Too shallow for it, the cabinet carries it no longer: the sink goes, and no cabinet beside it is blamed.
    await e.edit(() => e.commands.setCabinetSize('d', 40, true, e.pieces('base')[1]!));
    assert.deepEqual([e.refused.length, e.pieces('sink-top').length, e.said.at(-1)], [1, 0, 'The sink is taken out: no worktop has room for it any more.']);
  }
});

test('a cabinet beside an old sink that never had room can still be taken out', async () => {
  const e = editor([60, 60], 'drawers'), [first, second] = e.pieces('base') as [EditorCabinet, EditorCabinet];
  createSceneCommands(() => e.model.scene, { studioCtx }).addKitchenUnit('sink-top', { size: { w: 50 } });
  e.pieces('sink-top')[0]!.x = first.x + 29;
  assert.match(newMisfit(null, e.model.scene)!.what, /sink's bowl/);
  await e.edit(() => e.commands.removeCabinet(second.id));
  assert.deepEqual([e.refused, e.pieces('base').length, e.pieces('sink-top').length], [[], 1, 0]);
});

test('a hob lies over drawers and an oven under a usual worktop, and does not go into them under a thin one', async () => {
  for (const unit of ['drawers', 'oven-under']) {
    const e = editor([60, 60, 60], unit), cabinets = () => e.model.scene.wardrobes.filter(piece => piece.state.unit !== 'hob-top');
    await e.edit(() => e.commands.addKitchenUnit('hob-top'));
    assert.deepEqual([e.refused, e.pieces('hob-top').length, cabinets().length], [[], 1, 3], unit);
    const hob = () => e.pieces('hob-top')[0]!, from = hob().x;
    await e.edit(() => e.commands.commitCabinetMove(hob(), { x: from + 20, z: hob().z, angle: 0 }));
    assert.deepEqual([e.refused, hob().x], [[], from + 20], unit + ': the side under it is cut for its shallow body');
    await e.edit(() => { e.commands.commitCabinetMove(hob(), { x: from, z: hob().z, angle: 0 }); });
  }
  const thin = editor([60, 60, 60], 'oven-under');
  await thin.edit(() => thin.commands.addKitchenUnit('hob-top'));
  await thin.inside(() => thin.pieces('base')[0]!, () => { for (const piece of thin.pieces('base')) piece.state.worktopThickness = 1.2; });
  assert.match(thin.refused[0] ?? '', /^oven stands \d+ mm into the hob$/);
});

/** A 90 cm cabinet of two bays with a sink over the partition, as designs saved before this have it. */
function oldDesign(): EditorScene {
  const scene: EditorScene = { ...startingScene(), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  delete scene.studio;
  const commands = createSceneCommands(() => scene, { studioCtx }), base = commands.addKitchenUnit('base')!;
  commands.setCabinetSize('w', 90, false, base);
  commands.addKitchenUnit('sink-top');
  Object.assign(base.state, { n: 2, secs: [[EMPTY], [structuredClone(EMPTY)]] });
  return scene;
}
test('an old design with a partition in its sink opens, can be changed, and Design check blocks it', async () => {
  const scene = oldDesign(), model = createEditorModel(studioCtx, scene), refused: string[] = [];
  assert.deepEqual(engineBlockers(studioCtx, drawingInputOf(scene)).map(found => found.message).filter(message => /sink's bowl/.test(message)).length, 1);
  const { history } = createEditorEdits(studioCtx, model, { refused: misfit => { refused.push(misfit.what); } });
  const commands = createSceneCommands(() => model.scene, { studioCtx, roomUnder, checkpoint: () => history.checkpoint(model.snapshot()) });
  commands.setCabinetSize('h', 80, false, model.scene.wardrobes[0]);
  await new Promise<void>(done => { setImmediate(done); });
  assert.deepEqual([refused, model.scene.wardrobes[0]!.state.h], [[], 80]);
});

test('a sink whose neighbour goes is made narrower where it stands, and says so', async () => {
  const e = await withSink([60, 60, 60]), sink = () => e.pieces('sink-top')[0]!, at = sink().x;
  assert.deepEqual([sink().state.w, at], [60, e.pieces('base')[1]!.x]);
  await e.edit(() => e.commands.removeCabinet(e.pieces('base')[2]!.id));
  assert.deepEqual([e.refused, sink().state.w, sink().x, stands(e)], [[], 50, at, true]);
  assert.deepEqual(e.said, ['The sink is now 50 cm wide, to fit the cabinet under it.']);
});

test('a sink put by hand where it stood already, or nearly, is refused with the reason and leaves no undo step', async () => {
  const e = await withSink([60, 90, 60]), sink = () => e.pieces('sink-top')[0]!, at = sink().x;
  assert.equal(at, e.pieces('base')[1]!.x);
  await e.edit(() => e.commands.commitCabinetMove(sink(), { x: at + 12, z: sink().z, angle: 0 }));
  assert.deepEqual([e.refused, sink().x], [["side stands 18 mm into the sink's bowl"], at]);
  e.undo();
  assert.equal(e.pieces('sink-top').length, 0, 'one undo takes back the sink itself');
});

test('a hob lies over whatever stands upright between two cabinets: a side, a separator pane, a partition', async () => {
  const e = editor([60, 60]), [first, second] = e.pieces('base') as [EditorCabinet, EditorCabinet];
  await e.inside(() => first, state => { state.n = 2; state.secs = [[EMPTY], [structuredClone(EMPTY)]]; });
  const pane = createSceneCommands(() => e.model.scene, { studioCtx }).addKitchenUnit('end-panel')!, edge = first.x + 30, wide = pane.state.w;
  Object.assign(pane, { x: edge + wide / 2, z: first.z });
  second.x += wide;
  await e.edit(() => e.commands.addKitchenUnit('hob-top'));
  const hob = () => e.pieces('hob-top')[0]!;
  for (const x of [first.x + 5, edge + wide / 2]) {
    await e.edit(() => e.commands.commitCabinetMove(hob(), { x, z: hob().z, angle: 0 }));
    assert.deepEqual([e.refused, Math.round(hob().x)], [[], Math.round(x)]);
  }
  // Under a thin worktop its body reaches the partition itself: that one is cut open for it as a side is.
  await e.edit(() => { e.commands.commitCabinetMove(hob(), { x: first.x + 5, z: hob().z, angle: 0 }); });
  await e.inside(() => e.pieces('base')[0]!, () => { for (const piece of e.model.scene.wardrobes) if (piece !== hob()) piece.state.worktopThickness = 2; });
  assert.deepEqual([e.refused, e.pieces('base').map(piece => [piece.state.n, piece.state.worktopThickness]), hob().x], [[], [[2, 2], [1, 2]], first.x + 5]);
});

test('a sink turned over its cabinet takes no less room than it has', async () => {
  const e = await withSink([60, 60, 60]), sink = () => e.pieces('sink-top')[0]!;
  for (const angle of [0, 5, 30]) {
    await e.inside(sink, state => { state.w = 60; });
    const scene = structuredClone(e.model.scene), wide = scene.wardrobes.find(piece => piece.state.unit === 'sink-top')!;
    for (const piece of scene.wardrobes) if (piece !== wide) piece.state.d = 80;
    Object.assign(wide, { angle });
    wide.state.w = 80;
    assert.match(newMisfit(null, scene)?.what ?? 'nothing', /^side stands [\d.]+ mm into the sink's bowl$/, `${angle} degrees`);
  }
});

test('a turned sink takes the room it has, not that of the box round it', async () => {
  const e = await withSink([90, 90]), scene = structuredClone(e.model.scene), sink = scene.wardrobes.find(piece => piece.state.unit === 'sink-top')!;
  for (const piece of scene.wardrobes) if (piece !== sink) piece.state.d = 80;
  const area = (angle: number) => {
    Object.assign(sink, { angle });
    const [cut] = worktopCutouts(studioCtx, worktopsOf(studioCtx, scene.wardrobes), scene.wardrobes);
    return bodySeenFrom({ x: sink.x, z: sink.z, angle: 0 }, cut!).reduce((sum, { x0, x1, z0, z1 }) => sum + (x1 - x0) * (z1 - z0), 0);
  };
  sink.state.w = 60;
  const straight = area(0);
  for (const angle of [20, 45, 70]) assert.ok(area(angle) <= straight && area(angle) > straight * .9, `${angle} degrees: ${area(angle)} of ${straight}`);
});

test('Design check offers no partition that the bowl would stop, and says why; without a sink it offers it', async () => {
  const shelf = { i: 0, orientation: 'horizontal' as const, y: 37, x0: 0, x1: 86.4 }, { offered } = createOfferedFixes({ studioCtx });
  const span = (e: ReturnType<typeof editor>) => {
    const input = drawingInputOf(e.model.scene), found = offered(input, evaluate(studioCtx, buildModel(studioCtx, input))).findings.find(one => one.id.includes('shelf-span'))!;
    return { fixes: found.fixes.map(fix => fix.label), why: found.why };
  };
  const bare = editor([90]), under = await withSink([90]);
  for (const e of [bare, under]) e.pieces('base')[0]!.state.dividers = [{ ...shelf }];
  assert.deepEqual(span(bare).fixes, ['Split the bay', 'Show']);
  assert.deepEqual(span(under).fixes, ['Show']);
  assert.match(span(under).why, /A partition from top to bottom does not go here: partition stands 18 mm into the sink's bowl\.$/);
});

test('a sink and a hob in one place are told by their places on the worktop, not as a fault of the cabinet under them', async () => {
  const e = await withSink([90]), scene = structuredClone(e.model.scene), sink = scene.wardrobes.at(-1)!;
  createSceneCommands(() => scene, { studioCtx }).addKitchenUnit('hob-top');
  Object.assign(scene.wardrobes.at(-1)!, { x: sink.x, y: sink.y, z: sink.z });
  scene.wardrobes = scene.wardrobes.filter(piece => piece.id === sink.id || piece.state.unit === 'hob-top' || piece === scene.wardrobes[0]);
  assert.equal(newMisfit(null, scene), null);
});

test('an old kitchen with a sink too wide for its cabinet: Design check blocks it, and one tap makes it fit', async () => {
  const scene: EditorScene = { ...startingScene(), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  delete scene.studio;
  // As Add put one before it knew the bowl: 80 cm over the middle of three cabinets of 60.
  const old = createSceneCommands(() => scene, { studioCtx });
  for (const beside of [false, true, true]) old.addKitchenUnit('base', { beside });
  assert.equal(old.addKitchenUnit('sink-top')!.state.w, 80);
  const e = editor([]);
  e.model.scene.wardrobes.push(...scene.wardrobes);
  const sink = () => e.pieces('sink-top')[0]!, at = sink().x;
  const found = () => evaluate(studioCtx, buildModel(studioCtx, drawingInputOf(e.model.scene))).findings.filter(one => one.severity === 'blocking');
  const about = found().find(one => one.piece === sink().id)!;
  assert.deepEqual([about.title, about.fixes[0]!.label], ['K4: the sink has no room in the cabinet under it', 'Put it where it has room, 60 cm wide']);
  assert.deepEqual(fixAsActions(about.fixes[0]!.action, 4)!.map(step => step.do), ['resize', 'move']);
  await e.edit(() => e.commands.moveOntoWorktop(sink().id));
  assert.deepEqual([e.refused, sink().state.w, Math.round(sink().x - at), found()], [[], 60, 0, []]);
});

const { parseDesignSpec } = createDesignSpecCodec({ studioCtx }), offer = createSpecOffer(studioCtx);
const spec = (asked: object, options: { onto?: EditorScene; opening?: boolean } = {}) => buildFromSpec(parseDesignSpec({ specVersion: 1, ...asked }), 't', { offer, ...options });
const built = (kitchen: readonly object[], opening = false) => spec({ room: { width: 500, depth: 400 }, kitchen }, { opening });
const sceneOf = (result: ReturnType<typeof built>) => { assert.ok(result.ok, JSON.stringify(result)); return createEditorMapper({ studioCtx }).projectToScene(result.project)!; };
const sinkIn = (scene: EditorScene) => scene.wardrobes.find(piece => piece.state.unit === 'sink-top')!;
test('a design spec: a sink with no width fits its cabinet, one with no room for its bowl is refused with what works', () => {
  const run = [{ unit: 'base', against: 1, from: 50 }, { unit: 'base' }, { unit: 'base' }];
  for (const place of [{}, { against: 1 }]) {
    assert.equal(sinkIn(sceneOf(built([...run, { unit: 'sink-top', ...place }]))).state.w, 60);
  }
  const refused = built([...run, { unit: 'sink-top', width: 60, against: 1, from: 90 }]);
  assert.deepEqual(refused.ok ? [] : refused.problems, [{ path: 'kitchen[3].from', message: 'The sink has no room there in the cabinet under it: the nearest "from" on wall 1 is 110.' }]);
  const wide = built([...run, { unit: 'sink-top', against: 1, from: 100 }]);
  assert.deepEqual(wide.ok ? [] : wide.problems, [{ path: 'kitchen[3].from', message: 'The sink has no room there in the cabinet under it: the nearest "from" on wall 1 is 110, 60 cm wide.' }]);
  const never = built([...run, { unit: 'sink-top', width: 100, against: 1, from: 90 }]);
  assert.deepEqual(never.ok ? [] : never.problems, [{ path: 'kitchen[3].from', message: 'The sink has no room there in the cabinet under it: the nearest "from" on wall 1 is 110, 60 cm wide.' }]);
});

test('a design given before opens as it was given: its sink keeps its width and its place', () => {
  const run = (unit: string) => [{ unit, against: 1, from: 50 }, { unit }, { unit }];
  for (const [unit, place, at] of [['base', {}, -110], ['base', { against: 1 }, -110], ['base', { against: 1, from: 95 }, -115], ['drawers', {}, -110], ['drawers', { against: 1 }, -110]] as const) {
    const scene = sceneOf(built([...run(unit), { unit: 'sink-top', ...place }], true)), sink = sinkIn(scene);
    assert.deepEqual([scene.wardrobes.length, sink.state.w, sink.x], [4, 80, at], unit + ' ' + JSON.stringify(place));
  }
});

test('whatever else one change does, a sink is asked only for room under itself', () => {
  // A wall cabinet moved beside another at the corner: their doors meet, until the change is finished and they are hung the other way.
  const doors = { do: 'doors', layout: 'bay' }, onto = sceneOf(spec({ room: { width: 350, depth: 300, height: 255 }, kitchen: [
    { unit: 'upper', against: 2, from: 0, width: 100, steps: [{ do: 'fill', bay: 1, purpose: 'food' }, doors] }, { unit: 'upper', against: 1, from: 20, width: 83, steps: [doors] },
    { unit: 'base', against: 1, from: 0 }, { unit: 'base' }, { unit: 'base' }, { unit: 'base' }, { unit: 'sink-top', width: 50, against: 1, from: 65 }] }));
  const after = sceneOf(spec({ edit: [{ piece: 2, against: 1, from: 227 }, { piece: 4, remove: true }] }, { onto }));
  assert.deepEqual([after.wardrobes.length, sinkIn(after)?.state.w], [6, 50]);
});

test('an assistant is offered what can be done under a sink, with an example that is kept, and told why the rest cannot', () => {
  const scene = sceneOf(spec({ room: { width: 400, depth: 300 }, kitchen: [{ unit: 'base', against: 1, from: 0, width: 100 }, { unit: 'sink-top', width: 50, against: 1, from: 25 }] }));
  const { actions, notNow } = partActions(scene, { piece: 1, bay: 1 }, offer), partition = actions.find(one => one.do === 'place-partition')!;
  const { do: step, piece, ...values } = partition.example;
  assert.ok(spec({ edit: [{ piece, steps: [{ do: step, ...values }] }] } as object, { onto: scene }).ok, 'a partition beside the bowl: ' + JSON.stringify(partition.example));
  assert.equal(notNow.find(one => one.do === 'split-bay')?.why, "It would not work that way: partition stands 18 mm into the sink's bowl.");
});

test('a bay is kept empty for the sink exactly where the bowl hangs in it, not beside it', () => {
  // The sink's rim lies 1.5 cm over the next cabinet; its bowl hangs in the first alone.
  const scene = sceneOf(spec({ room: { width: 400, depth: 300 }, kitchen: [{ unit: 'base', against: 1, from: 0, width: 80 }, { unit: 'base', width: 80 }, { unit: 'sink-top', width: 50, against: 1, from: 31.5 }] }));
  const fill = (piece: number) => spec({ edit: [{ piece, steps: [{ do: 'fill', bay: 1, purpose: 'food' }] }] }, { onto: scene });
  const [under, beside] = [fill(1), fill(2)];
  assert.match(under.ok ? '' : under.problems[0]!.message, /^It stands under the sink: it stays empty for the bowl and the pipes\./);
  assert.ok(beside.ok, JSON.stringify(beside));
  // Nor is the bay beside a sink that is built into the same cabinet.
  const steps = [{ do: 'split-bay', bay: 1 }, { do: 'place-fitting', bay: 1, kind: 'sink' }, { do: 'fill', bay: 2, purpose: 'food' }];
  const own = spec({ room: { width: 400, depth: 300 }, kitchen: [{ unit: 'base', against: 1, from: 0, width: 100, steps }] });
  assert.ok(own.ok, JSON.stringify(own));
});
