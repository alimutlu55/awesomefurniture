import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { KitchenConstructionKey } from '../../src/furniture/domain/construction/kitchen-parameters';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { worktopThickness } from '../../src/catalogue/domain/materials/configured-materials';
import { planInstallationLayout } from '../../src/layout/domain/kitchen/installation-layout';

/** What a change of a kitchen unit's construction does on its way: which refusal is said when two things are wrong, what is said
 * and kept of a change that is not recorded, and what a unit beside it takes over. And what the installation planner gives back
 * when it cannot plan. */
type Unit = Parameters<typeof createKitchenDesign>[1];
const unit = (id: number, x: number, change: object = {}, preset?: string, kind: Unit = 'base', z = 0, angle = 0) => ({ id, name: 'Unit ' + id, x, y: 0, z, angle,
  state: { ...createEditorState(PLATFORM_STUDIO), ...createKitchenDesign(PLATFORM_STUDIO, kind, preset), ...change }, chosen: nothingChosen() }) as EditorCabinet;
const pane = (id: number, x: number) => unit(id, x, {}, undefined, 'end-panel');
const sceneOf = (...wardrobes: EditorCabinet[]): EditorScene => ({ wardrobes, activeWardrobe: wardrobes[0]!.id, nextWardrobeId: 50 });
/** A blind corner and the cargo unit that returns from it, `gap` cm apart. */
const corner = (gap: number, id = 1, x = 0) => [unit(id, x, { w: 102 }, 'corner'), unit(id + 1, x + 22, {}, 'cargo', 'base', 44 + gap, 270)];
/** A unit whose whole front the return covers: a strip has nowhere to go. */
const covered = () => sceneOf(unit(1, 0), unit(2, 0, { w: 60 }, 'cargo', 'base', 49, 270));

/** The change made: the answer, the ports called in order, each with whether the scene was still as before, and that at the end. */
function set(scene: EditorScene, key: KitchenConstructionKey, value: number, recordHistory?: boolean) {
  const before = JSON.stringify(scene), calls: string[] = [], untouched = () => JSON.stringify(scene) === before ? 'as it was' : 'changed';
  const commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, checkpoint: () => { calls.push('checkpoint, ' + untouched()); },
    discardCheckpoint: () => { calls.push('discardCheckpoint'); }, report: message => { calls.push(message); } });
  return { kept: commands.setKitchenConstruction(key, value, recordHistory), calls, scene: untouched() };
}
const NARROW = 'This corner needs at least 50 mm for its fronts and handles to pass each other.';
const NO_RETURN = 'The corner strip needs a perpendicular return and an exposed front beside it.';
const NO_ROOM = 'That construction change does not fit the room or the existing fittings.';
/** A piece of furniture hung just over the unit: anything that makes the unit taller runs into it. */
const under = (scene: EditorScene, clear: number) => { const { h } = scene.wardrobes[0]!.state;
  scene.wardrobes.push({ id: 9, name: 'Hung', x: 0, y: h + clear, z: 0, angle: 0, state: { ...createEditorState(PLATFORM_STUDIO), w: 40, h: 60, d: 30 }, chosen: nothingChosen() }); return scene; };

test('of two refusals at once the first is said, alone, and nothing is touched', () => {
  const refused = (said: string) => ({ kept: false, calls: [said], scene: 'as it was' });
  assert.deepEqual(set(covered(), 'cornerStrip', 31), refused('Choose 0.1–30 cm here: anything else cannot be built.'), 'out of its range, and no return to stand beside');
  assert.deepEqual(set(covered(), 'cornerStrip', 3), refused(NARROW), 'too narrow, and no return to stand beside');
  assert.deepEqual(set(covered(), 'cornerStrip', 6), refused(NO_RETURN), 'no return to stand beside, and no room for it');
  assert.deepEqual(set(under(sceneOf(...corner(5)), 4), 'cornerStrip', 3), refused(NARROW));
  assert.deepEqual(set(under(sceneOf(unit(1, 0)), 4), 'plinthHeight', 31), refused('Choose 0–30 cm here: anything else cannot be built while the unit stays a height it is made in.'));
  assert.deepEqual(set(under(sceneOf(unit(1, 0)), 4), 'plinthHeight', 18), refused(NO_ROOM));
});

test('a change that is not recorded is refused without a word and takes no checkpoint', () => {
  for (const [scene, key, value] of [[covered(), 'cornerStrip', 31], [covered(), 'cornerStrip', 3], [covered(), 'cornerStrip', 6], [under(sceneOf(unit(1, 0)), 4), 'plinthHeight', 18]] as const)
    assert.deepEqual(set(scene, key, value, false), { kept: false, calls: [], scene: 'as it was' }, `${key} ${value}`);
  assert.deepEqual(set(sceneOf(unit(1, 0)), 'plinthHeight', 12, false), { kept: true, calls: [], scene: 'changed' });
  assert.deepEqual(set(sceneOf(unit(1, 0)), 'plinthHeight', 12), { kept: true, calls: ['checkpoint, as it was'], scene: 'changed' }, 'recorded: once, before anything changes');
});

test('some refusals are never said: the value it has, a setting it has no part for, a split its fridge door has no room for', () => {
  const silent = { kept: false, calls: [], scene: 'as it was' };
  assert.deepEqual(set(sceneOf(unit(1, 0)), 'plinthHeight', 8), silent);
  assert.deepEqual(set(sceneOf(unit(1, 0, { cornerStrip: 6 })), 'cornerStrip', 6), silent);
  assert.deepEqual(set(sceneOf(unit(1, 0)), 'fridgeSplit', 40), silent);
  assert.deepEqual(set(sceneOf(unit(1, 0, {}, 'fridge-under')), 'fridgeSplit', 80), silent);
  assert.deepEqual(set(sceneOf(unit(1, 0)), 'plinthHeight', NaN), silent);
});

test('a panel two units share is one board: the unit beside takes its thickness, and loses it with it', () => {
  const beside = (change: object) => sceneOf(unit(1, 0, { rightPanelThickness: 1.8 }), unit(2, 61.8, change));
  const panels = (scene: EditorScene) => scene.wardrobes.map(({ state: s }) => [s.leftPanelThickness, s.rightPanelThickness, s.endPanelThickness, s.endPanelSides]);
  const own = beside({ leftPanelThickness: 1.8 });
  assert.equal(set(own, 'rightPanelThickness', 1.6).kept, true);
  assert.deepEqual(panels(own), [[0, 1.6, undefined, [1]], [1.6, undefined, undefined, [-1]]]);
  const older = beside({ endPanelThickness: 1.8 });
  assert.equal(set(older, 'rightPanelThickness', 1.6).kept, true);
  assert.deepEqual(panels(older), [[0, 1.6, undefined, [1]], [1.6, undefined, 1.6, [-1, 1]]], 'the older setting for both sides goes with it');
  const listed = beside({ endPanelSides: [-1] });
  assert.equal(set(listed, 'rightPanelThickness', 0).kept, true);
  assert.deepEqual(panels(listed), [[0, 0, undefined, undefined], [0, undefined, undefined, undefined]]);
});

test('what stands on the worktop rises and sinks with it', () => {
  const sink = { ...unit(3, 0, {}, undefined, 'sink-top'), y: 90 }, scene = sceneOf(unit(1, 0), sink), { state } = scene.wardrobes[0]!;
  sink.y = state.h + worktopThickness(PLATFORM_STUDIO, state);
  const rises = (key: KitchenConstructionKey, value: number) => { const y = sink.y; assert.equal(set(scene, key, value).kept, true, key); return Math.round((sink.y - y) * 1e4) / 1e4; };
  assert.deepEqual([rises('plinthHeight', 12), rises('plinthHeight', 5)], [4, -7]);
});

test('a plan that cannot be made gives everything back as it was, the boards joined on the way too', () => {
  const doubled = () => [unit(1, 0), pane(2, 30.9), pane(3, 30.9), unit(4, 61.8)], end = unit(5, 1000, { leftPanelThickness: 1.8 });
  /** A wall `clear` cm from that unit's left side, where its panel goes. */
  const wall = (clear: number) => ({ id: 'wall:w', x: 1000 - end.state.w / 2 - clear - 2, y: 0, z: 0, angle: 90, state: { w: 300, h: 260, d: 4 }, chosen: nothingChosen() });
  const planned = planInstallationLayout(PLATFORM_STUDIO, [...doubled(), end], [wall(1)], true);
  assert.deepEqual([planned.valid, [...planned.removed], planned.boxes.map(p => p.id)], [true, [[3, 2]], [1, 2, 4, 5]]);
  assert.ok(Math.abs(planned.boxes[3]!.x - 1000.8) < 1e-7, 'the panel stands clear of the wall');
  const input = [...doubled(), end], before = structuredClone(input), refused = planInstallationLayout(PLATFORM_STUDIO, input, [wall(-1)], true);
  assert.deepEqual([refused.valid, refused.removed.size], [false, 0]);
  assert.deepEqual(refused.boxes, before);
  assert.ok(refused.boxes.every((p, n) => p !== input[n]), 'copies: the pieces handed in are never handed back');
});
