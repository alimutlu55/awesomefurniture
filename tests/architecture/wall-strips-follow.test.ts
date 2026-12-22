// Filler strips in the editor: put on, taken off and made wider (application/commands/wall-strip-commands.ts), and kept as
// wide as their gaps after every edit, in the same undo step (application/projects/strips-follow.ts).
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createSeveralCommands } from '../../src/application/commands/several-commands';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { createEditorModel } from '../../src/application/projects/editor-model.js';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import type { Misfit } from '../../src/application/projects/misfit';
import { drawPlan } from '../../src/domain/studio/studio-draw';
import { moveWall } from '../../src/domain/studio/studio-edit';
import type { Studio } from '../../src/domain/studio/studio';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import { createReportingHistory } from '../../src/presentation/editor/reporting-history';

const S = PLATFORM_STUDIO, r = (n: number) => Math.round(n * 1000) / 1000;
/** A room `wide` between its side walls' faces, middle at 0, its back wall's face at z 0, 240 cm high. */
const room = (wide: number, high = 240): Studio => {
  const x = wide / 2 + 5, plan = drawPlan(S, [{ x: -x, z: -5 }, { x, z: -5 }, { x, z: 395 }, { x: -x, z: 395 }], [], { thickness: 10, height: high }, () => null);
  assert.equal(plan.refused, undefined);
  return plan.studio;
};
const wardrobe = (over: Partial<EditorState> = {}): EditorState => ({ ...createEditorState(S), w: 210, h: 230, d: 60, n: 3, secs: [[], [], [], [], [], []], doors: 'hinged', ...over }) as EditorState;
/** The editor's scene, commands and history, with one piece in the room. */
function editor(state: EditorState, studio: Studio, x = 0) {
  const scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x, y: 0, z: 30, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2, studio } as EditorScene;
  const model = createEditorModel(S, scene), refused: Misfit[] = [], gone: string[] = [], said: string[] = [];
  const { history, sceneHistory } = createReportingHistory(S, model, undefined, m => { refused.push(m); }, said => { gone.push(...said); });
  const commands = createSceneCommands(() => model.scene, { studioCtx: S, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint, report: m => said.push(m) });
  const piece = () => model.scene.wardrobes[0]!;
  return { model, history, sceneHistory, commands, refused, gone, said, piece, strips: () => piece().state.wallStrips, edges: () => [r(piece().x - piece().state.w / 2), r(piece().x + piece().state.w / 2)] };
}
const settled = () => new Promise<void>(done => { setImmediate(done); });
const wallAt = (studio: Studio, x: number) => studio.walls.find(w => [w.a, w.b].every(id => Math.abs(studio.corners.find(c => c.id === id)!.x - x) < .01))!;

test('strips · put on where there is a gap, each takes it and the piece keeps its size; taken off, the gap is left', async () => {
  const e = editor(wardrobe(), room(220));
  assert.deepEqual(e.commands.wallStripOffers(), [{ side: 'left' }, { side: 'right' }, { side: 'top' }]);
  assert.ok(e.commands.setWallStrip('left') && e.commands.setWallStrip('right'));
  await settled();
  assert.deepEqual([e.strips(), e.edges(), e.piece().state.h], [{ left: 5, right: 5 }, [-105, 105], 230]);
  assert.deepEqual(e.commands.wallStripOffers(), [{ side: 'left', width: 5 }, { side: 'right', width: 5 }, { side: 'top' }]);
  assert.ok(e.commands.setWallStrip('top'));
  assert.equal(e.strips()!.top, 10);
  assert.ok(e.commands.setWallStrip('left', null));
  await settled();
  assert.deepEqual([e.strips(), e.edges()], [{ right: 5, top: 10 }, [-105, 105]]);
});

test('strips · put on where the piece touches the wall, the carcass gives way on that side alone; a wider strip takes more of it, a narrower one gives it back', async () => {
  const e = editor(wardrobe({ w: 200 }), room(300), -50);
  assert.ok(e.commands.setWallStrip('left'), e.said.join());
  await settled();
  assert.deepEqual([e.strips(), e.edges()], [{ left: 5 }, [-145, 50]]);
  assert.ok(e.commands.setWallStrip('left', 8));
  assert.deepEqual([e.strips(), e.edges()], [{ left: 8 }, [-142, 50]]);
  assert.ok(e.commands.setWallStrip('left', 3));
  assert.deepEqual([e.strips(), e.edges()], [{ left: 3 }, [-147, 50]]);
  assert.equal(e.commands.setWallStrip('left', 20), false);
  assert.match(e.said.at(-1)!, /30.*150/);
  const low = editor(wardrobe({ h: 240 }), room(220));
  assert.ok(low.commands.setWallStrip('top', 6), low.said.join());
  assert.deepEqual([low.strips(), low.piece().state.h], [{ top: 6 }, 234]);
});

test('strips · one undo step takes a strip and the width it took back', async () => {
  const e = editor(wardrobe({ w: 200 }), room(300), -50);
  e.commands.setWallStrip('left');
  await settled();
  e.sceneHistory.undo();
  assert.deepEqual([e.strips(), e.edges()], [undefined, [-150, 50]]);
  e.sceneHistory.redo();
  assert.deepEqual([e.strips(), e.edges()], [{ left: 5 }, [-145, 50]]);
});

test('strips · refused with the reason where the inside does not fit, there is no wall, or the piece takes none, and nothing changes', () => {
  const narrow = editor(wardrobe({ w: 40, n: 1, secs: [[{ k: 'drawer', h: 22 }], [], [], [], [], []] }), room(300), -130), least = narrow.piece().state.w;
  while (narrow.commands.setCabinetSize('w', narrow.piece().state.w - 1)) { /* to its narrowest */ }
  const at = narrow.piece();
  at.x = -150 + at.state.w / 2;
  const was = JSON.stringify(at);
  assert.ok(at.state.w <= least);
  assert.equal(narrow.commands.setWallStrip('left'), false);
  assert.match(narrow.said.at(-1)!, /what is inside/);
  assert.equal(JSON.stringify(narrow.piece()), was);
  const full = editor(wardrobe({ w: 100, n: 1, h: 60, secs: [[{ k: 'drawer', h: 18 }, { k: 'drawer', h: 18 }], [], [], [], [], []] }), room(220, 60)), held = JSON.stringify(full.piece());
  assert.equal(full.commands.setWallStrip('top', 15), false);
  assert.match(full.said.at(-1)!, /what is inside/);
  assert.equal(JSON.stringify(full.piece()), held, 'a drawer is never the price of a strip');
  const open = editor(wardrobe(), room(400));
  assert.equal(open.commands.setWallStrip('left'), false);
  assert.match(open.said.at(-1)!, /No wall/);
  assert.deepEqual(open.commands.wallStripOffers(), [{ side: 'top' }]);
});

test('strips · a wall moved, the piece resized, moved away or a neighbour put in the gap: each strip takes the gap there is, or goes with one message, and undo brings it back', async () => {
  const e = editor(wardrobe({ wallStrips: { left: 5, right: 5 } }), room(220));
  const edit = async (change: () => unknown) => { change(); await settled(); };
  // The right wall 3 cm out.
  await edit(() => { e.history.checkpoint(e.model.snapshot()); const studio = e.model.scene.studio!, wall = wallAt(studio, 115);
    const out = [3, -3].map(by => moveWall(S, studio, wall.id, by)!).find(next => next.corners.some(c => Math.abs(c.x - 118) < .01))!; e.model.scene.studio = out; });
  assert.deepEqual([e.strips(), e.gone], [{ left: 5, right: 8 }, []]);
  await edit(() => e.commands.setCabinetSize('w', 212));
  assert.deepEqual([e.strips(), e.edges()], [{ left: 4, right: 7 }, [-106, 106]]);
  await edit(() => e.commands.setCabinetPose('x', 2.04));
  assert.deepEqual(e.strips(), { left: 6, right: 4.9 }, 'to a tenth, rounded down');
  await edit(() => e.commands.setCabinetPose('x', 5.5));
  assert.deepEqual(e.strips(), { left: 9.5 });
  assert.deepEqual(e.gone, ['Wardrobe 1: the filler strip at the right wall is gone. There is no gap there now that a strip closes.']);
  e.sceneHistory.undo();
  assert.deepEqual(e.strips(), { left: 6, right: 4.9 });
  await edit(() => e.commands.setCabinetPose('z', 200));
  assert.deepEqual(e.strips(), { left: 6, right: 4.9 }, 'still between the side walls');
  await edit(() => e.commands.setCabinetPose('angle', 90));
  assert.equal(e.strips(), undefined);
  assert.equal(e.gone.at(-1), '2 filler strips are gone. There is no gap there now that a strip closes.');
  assert.equal(e.refused.length, 0);
});

test('strips · a copy keeps a strip only where it has the gap, and says nothing of it', async () => {
  const e = editor(wardrobe({ w: 80, n: 1, wallStrips: { left: 5, top: 10 } }), room(400), -155);
  await new Promise<void>(done => { e.commands.addCabinet(true); setImmediate(done); });
  const [was, copy] = e.model.scene.wardrobes;
  assert.deepEqual([was!.state.wallStrips, copy!.state.wallStrips, e.gone], [{ left: 5, top: 10 }, { top: 10 }, []]);
});

test('strips · one that nothing could screw on from inside is not kept', async () => {
  // A shelf 5 cm under the top leaves no room for a driver.
  const cabinet = wardrobe(), dividers = sectionWidths(S, cabinet).map((x1, i) => ({ i, orientation: 'horizontal' as const, x0: 0, x1, y: 213 }));
  const e = editor({ ...cabinet, dividers }, room(220, 235));
  assert.ok(e.commands.setWallStrip('top'), e.said.join());
  await settled();
  assert.equal(e.strips(), undefined);
  assert.match(e.refused[0]!.what, /batten cannot be screwed on from inside/);
});

test('strips · Fill the gap leaves a gap its strip closes: only the other side is offered and filled', async () => {
  const e = editor(wardrobe({ w: 200, wallStrips: { left: 5 } }), room(220), -5);
  assert.equal(e.commands.fillableSpace(), 15);
  assert.ok(e.commands.fillSpace());
  await settled();
  assert.deepEqual([e.strips(), e.edges(), e.commands.fillableSpace()], [{ left: 5 }, [-105, 110], 0]);
});

test('strips · a piece redrawn in Sketch keeps its strips, each as wide as the gap the drawing leaves', async () => {
  const e = editor(wardrobe({ wallStrips: { left: 5, right: 5, top: 10 } }), room(220));
  const sketch = createSketchCommands({ active: e.piece, checkpoint: () => { e.history.checkpoint(e.model.snapshot()); }, studioCtx: S }), read = sketch.read();
  assert.ok(read.ok);
  const redraw = async (size: Partial<typeof read.sketch>) => { assert.deepEqual(sketch.redraw({ ...read.sketch, ...size }), []); await settled(); return e.strips(); };
  assert.deepEqual(await redraw({}), { left: 5, right: 5, top: 10 });
  assert.deepEqual([await redraw({ w: 204, h: 226 }), e.piece().state.w], [{ left: 8, right: 8, top: 14 }, 204]);
  e.sceneHistory.undo();
  assert.deepEqual([e.strips(), e.piece().state.w, e.gone], [{ left: 5, right: 5, top: 10 }, 210, []]);
});

test('strips · several pieces: each keeps to its own walls, and copies made of all at once keep only what has a gap', async () => {
  const e = editor(wardrobe({ w: 80, n: 1, wallStrips: { left: 5 } }), room(400), -155);
  e.model.scene.wardrobes.push({ id: 2, name: 'Wardrobe 2', x: 155, y: 0, z: 30, angle: 0, state: wardrobe({ w: 80, n: 1, wallStrips: { right: 5 } }) });
  e.model.scene.nextWardrobeId = 3;
  e.history.checkpoint(e.model.snapshot());
  e.model.scene.wardrobes[1]!.x = 152;
  await settled();
  const all = () => e.model.scene.wardrobes.map(c => c.state.wallStrips);
  assert.deepEqual(all(), [{ left: 5 }, { right: 8 }]);
  const copies = createSeveralCommands({ studioCtx: S }).duplicatePieces(e.model.scene, [1, 2]);
  assert.ok(copies.ok);
  e.history.checkpoint(e.model.snapshot());
  e.model.restore(JSON.stringify(copies.scene));
  await settled();
  assert.deepEqual([all(), e.gone], [[{ left: 5 }, { right: 8 }, undefined, undefined], []]);
});
