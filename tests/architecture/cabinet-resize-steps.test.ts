import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';

/** What a new size and a new piece do on their way: a size that turns out not to fit is taken back whole, its checkpoint with
 * it, before anything is said; a piece added is said to have changed before it is put in as one undo step. */
const wardrobe = (change: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(PLATFORM_STUDIO), w: 200, h: 240, d: 60, n: 2, wt: [100, 100, 100, 100, 100, 100],
  secs: [[], [], [], [], [], []], dividers: [], ...change });
const at = (id: number, x: number, state: EditorDesign): EditorCabinet => ({ id, name: 'Piece ' + id, x, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() });
const sceneOf = (...wardrobes: EditorCabinet[]): EditorScene => ({ wardrobes, activeWardrobe: 1, nextWardrobeId: 9 });
/** A wall behind the pieces, with a soffit 30 cm up over its first two metres. */
const lowAtTheEnd = (scene: EditorScene): EditorScene => ({ ...scene, studio: { template: 'custom', corners: [{ id: 'a', x: -300, z: -36 }, { id: 'b', x: 300, z: -36 }],
  walls: [{ id: 'w', a: 'a', b: 'b', thickness: 12, height: 260 }], openings: [], ceilings: [{ id: 'k', wall: 'w', run: 'along', depth: 100, profile: [{ t: 0, y: 30 }, { t: 200, y: 30 }] }] } });

type Commands = ReturnType<typeof createSceneCommands>;
/** The command's answer, and the ports called in order, each with the width of the first piece at the time. */
function during(scene: EditorScene, act: (commands: Commands, blocked: (bay: number) => void) => unknown) {
  const calls: string[] = [], note = (what: string) => { calls.push(`${what} @${scene.wardrobes[0]!.state.w}`); };
  const commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, checkpoint: () => note('checkpoint'), discardCheckpoint: () => note('discard'), report: note });
  return { answer: act(commands, bay => note('bay ' + bay)), calls };
}
/** A scene as it is saved: a size taken back leaves a regular piece's shape undefined, which no save keeps. */
const saved = (scene: EditorScene): unknown => JSON.parse(JSON.stringify(scene));
const IN_THE_WAY = 'Something inside is in the way: move it or take it out, then change the size.';

test('a size a board inside does not allow is taken back before it is said, and the bay is named while it stands', () => {
  const board = () => sceneOf(at(1, 0, wardrobe({ dividers: [{ i: 0, orientation: 'vertical', x: 60, y0: 0, y1: 100 }] }))), scene = board(), before = saved(scene);
  assert.deepEqual(during(scene, (c, blocked) => c.setCabinetSize('w', 80, true, scene.wardrobes[0], blocked)),
    { answer: false, calls: ['checkpoint @200', 'bay 0 @80', 'discard @200', IN_THE_WAY + ' @200'] });
  assert.deepEqual(saved(scene), before);
  const quiet = board();
  assert.deepEqual(during(quiet, c => c.setCabinetSize('w', 80, false)), { answer: false, calls: [IN_THE_WAY + ' @200'] }, 'said even where it is not recorded');
  assert.deepEqual(saved(quiet), before);
});

test('a size the ceiling over it does not allow is taken back without a word', () => {
  const low = () => lowAtTheEnd(sceneOf(at(1, -150, wardrobe({ w: 100, h: 100, n: 1 })))), scene = low(), before = saved(scene);
  assert.deepEqual(during(scene, c => c.setCabinetSize('w', 160)), { answer: false, calls: ['checkpoint @100', 'discard @100'] });
  assert.deepEqual(saved(scene), before);
  assert.deepEqual(during(low(), c => c.setCabinetSize('w', 160, false)), { answer: false, calls: [] });
  assert.deepEqual(during(low(), c => c.setCabinetSize('h', 200)), { answer: false, calls: [] }, 'too high for it as it stands: refused before anything is changed');
});

test('a size with no room is refused before a checkpoint is taken; a size it has already does nothing', () => {
  const row = sceneOf(at(1, 0, wardrobe()), at(2, 200, wardrobe()), at(3, -200, wardrobe())), before = saved(row);
  assert.deepEqual(during(row, c => c.setCabinetSize('w', 220)), { answer: false, calls: ['That size would run into the wardrobe. Move it first. @200'] });
  assert.deepEqual(during(row, c => c.setCabinetSize('w', 220, false)).calls.length, 1, 'said where it is not recorded too');
  for (const [key, value] of [['w', 200], ['w', NaN], ['n', 90]] as const) assert.deepEqual(during(row, c => c.setCabinetSize(key, value)), { answer: false, calls: [] }, key + value);
  assert.deepEqual(saved(row), before);
});

test('a slope says its new angle once the width is taken, and only of a recorded change', () => {
  const sloped = () => { const scene = sceneOf(at(1, 0, wardrobe())); assert.equal(createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO }).applyShapeTemplate('sloped'), true); return scene; };
  assert.deepEqual(during(sloped(), c => c.setCabinetSize('w', 150)), { answer: true, calls: ['checkpoint @200', 'Width 150 cm · top panel now 31° @150'] });
  assert.deepEqual(during(sloped(), c => c.setCabinetSize('w', 150, false)), { answer: true, calls: [] });
  assert.deepEqual(during(sloped(), c => c.setCabinetSize('h', 200)), { answer: true, calls: ['checkpoint @200'] }, 'its height says nothing');
});

test('a new piece is put in after its checkpoint, selected and numbered on; one with no room changes nothing', () => {
  const scene = sceneOf(at(1, 0, wardrobe())), seen: number[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, checkpoint: () => { seen.push(scene.wardrobes.length); } });
  const added = commands.addCabinet(false, 'sloped');
  assert.deepEqual([seen, scene.wardrobes.at(-1) === added, added?.id, scene.activeWardrobe, scene.nextWardrobeId], [[1], true, 9, 9, 10]);
  assert.equal(added?.state.shape?.template, 'sloped');
  const copy = commands.addCabinet(true, undefined, undefined, undefined, scene.wardrobes[0]);
  assert.deepEqual([copy?.id, copy?.angle, copy?.state.w, copy?.state.shape], [10, 0, 200, undefined], 'a copy is of the piece asked for, not the selected one');
  const before = saved(scene), full = lowAtTheEnd(scene);
  assert.deepEqual(during(full, c => c.addCabinet(false, undefined, 'w', { w: 650 })), { answer: null, calls: ['Wardrobe does not fit on the selected wall. @200'] });
  assert.deepEqual(saved({ ...full, studio: undefined }), before);
});
