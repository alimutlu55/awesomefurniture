// A part of the room dragged by its handle: where the part goes, the lines it catches and says it caught, how far it goes when
// the room allows no more, and what Shift, the end and Escape do. The room, its rules and its wardrobes are the real ones.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { outerEdgeHeight } from '../../src/room/domain/ceiling-edge';
import type { Studio } from '../../src/design/domain/studio/studio';
import { addCeiling } from '../../src/room/domain/studio-ceiling';
import { addOpening, moveOpening2D, moveWall } from '../../src/room/domain/studio-edit';
import { createStudio, rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createStudioEditor } from '../../src/layout/presentation/studio-editor';
import type { StudioEditorPorts } from '../../src/room/presentation/studio-editor.ports';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createChanges } from '../../src/editing/application/changes';
import { selectionOf } from '../helpers/selection';

type Selection = NonNullable<StudioEditorPorts['selectionState']['room']>;
type Surface = { studioWall?: string; studioOpening?: string; studioCeiling?: string };

/** The room editor over `studio`, `selection` chosen, seen from a corner: a centimetre along x is a pixel to the right, one
 * along z is .4 right and .3 down, one up is a pixel up. The wardrobe stands at `wardrobe`, or none does. */
function room(studio: Studio, selection: Selection, wardrobe?: { x: number; z: number }) {
  const model = createEditorModel(PLATFORM_STUDIO), told: string[] = [], steps: string[] = [];
  if (wardrobe) Object.assign(model.activeCabinet(), wardrobe); else model.scene.wardrobes = [];
  model.scene.studio = studio;
  const changes = createChanges(), selectionState = selectionOf(model, { room: selection }, changes), tell = (what: string) => () => { told.push(what); };
  const view = { onFloor: true };
  const editor = createStudioEditor({ studioCtx: PLATFORM_STUDIO, model, selectionState, changes, history: { checkpoint: snapshot => steps.push(snapshot) },
    sceneCommands: createSceneCommands(() => model.scene, { studioCtx: PLATFORM_STUDIO, checkpoint() {}, report() {} }),
    picking: { groundPoint: e => view.onFloor ? { x: e.clientX, z: e.clientY } : null, screenPoint: p => ({ x: p.x + p.z * .4, y: p.z * .3 - p.y }) },
    callbacks: { leaveFurniture() {}, selectionChanged() {}, openFields() {}, report() {}, redraw: tell('redrawn'), rebuild: tell('rebuilt'), refresh: tell('refreshed') } });
  const at = (x: number, y: number, shiftKey = false) => ({ pointerId: 1, button: 0, clientX: x, clientY: y, shiftKey, preventDefault() {}, stopPropagation() {} }) as unknown as PointerEvent;
  const surface = { setPointerCapture() {}, hasPointerCapture: () => false } as unknown as HTMLElement;
  const part = {
    corner: (id: string) => { const { x, z } = model.scene.studio!.corners.find(c => c.id === id)!; return { x, z }; },
    opening: (id: string) => { const { offset, sill } = model.scene.studio!.openings.find(o => o.id === id)!; return { offset, sill }; },
    ceiling: () => model.scene.studio!.ceilings![0]!,
  };
  return { ...editor, ...part, model, told, steps, view, selectionState,
    /** Takes a handle where it stands (from a pixel that is the origin), or a surface by the point it is touched at. */
    hold(from: string | Surface) {
      if (typeof from === 'string') editor.begin(at(0, 0), editor.handles().find(h => h.key.startsWith(from))!, surface);
      else assert.ok(editor.grab(at(0, 0), { point: { x: 0, y: 100, z: 0 }, object: { userData: { ...from } } }, surface));
    },
    /** The pointer is `x`, `y` pixels from where it took hold. */
    to(x: number, y: number, shift = false) { told.length = 0; editor.move(at(x, y, shift)); },
    lines: () => editor.guides().map(guide => guide.label), why: () => editor.reason()?.text };
}
const wall = (id: string): Selection => ({ kind: 'wall', id });
/** Pixels that carry a grip `d` centimetres along z, as `room` is seen. */
const deep = (d: number): [number, number] => [d * .4, d * .3];
const boxed = () => addCeiling(createStudio('bedroom'), 'w1', 'box')!;
const boxOnTheDoorsWall = () => addCeiling(createStudio('bedroom'), 'w2', 'box')!;

test('a corner squares with its neighbours and says so; with Shift it stays under the pointer', () => {
  const r = room(createStudio('bedroom'), wall('w1'));
  r.hold('corner:c2');
  r.to(-30, .05);
  assert.deepEqual([r.corner('c2'), r.lines(), r.why()], [{ x: 176, z: -6 }, ['Square', '94.5°'], undefined]);
  r.to(-30, .05, true);
  assert.deepEqual([r.corner('c2'), r.lines()], [{ x: 176, z: -5.9 }, ['95°']]);
  r.to(-30, 20);
  assert.deepEqual([r.corner('c2'), r.told], [{ x: 176, z: 14 }, ['redrawn']]);
});

test('a pointer over no floor leaves a corner where it was, and nothing is drawn', () => {
  const r = room(createStudio('bedroom'), wall('w1'));
  r.hold('corner:c2');
  r.to(-30, 20);
  r.view.onFloor = false;
  r.to(-60, 40);
  assert.deepEqual([r.corner('c2'), r.told], [{ x: 176, z: 14 }, []]);
  r.end();
  assert.deepEqual([r.corner('c2'), r.steps.length], [{ x: 176, z: 14 }, 1]);
});

test('a drag the room refuses goes as far as it can, says why, and shows no line it did not reach', () => {
  const r = room(createStudio('bedroom'), wall('w1'));
  r.hold('corner:c2');
  r.to(-30, 20);
  r.to(-500, 0);
  assert.deepEqual([r.corner('c2'), r.lines(), r.why()], [{ x: -192.2, z: -1.7 }, ['155.5°'], 'Walls cannot cross each other. Move the corner back.']);
});

test('"+" at a free end draws a wall that follows the pointer, and the new wall is what is chosen', () => {
  const r = room(createStudio('wall'), wall('w1'));
  r.hold('extend:c2');
  r.to(30, 200);
  r.to(40, 210);
  assert.deepEqual([r.corner('c2'), r.corner('c3'), r.model.scene.studio!.walls.length], [{ x: 200, z: -6 }, { x: 40, z: 210 }, 2]);
  assert.equal(r.end(), true);
  assert.deepEqual([r.selectionState.room, r.steps.length], [wall('w2'), 1]);
});

test('"+" over no floor draws no wall', () => {
  const r = room(createStudio('wall'), wall('w1'));
  r.hold('extend:c2');
  r.view.onFloor = false;
  r.to(30, 200);
  r.view.onFloor = true;
  r.to(40, 210);
  assert.deepEqual([r.model.scene.studio!.walls.length, r.told], [1, []]);
});

test('a wall moves across the floor and catches the face of a wall it runs along', () => {
  // The wall beside an alcove, 30 in front of the one on its other side.
  const r = room(moveWall(createStudio('alcove'), 'w1', 30)!, wall('w1')), to = (d: number, shift = false) => { r.to(...deep(d), shift); return [r.corner('c1').z, r.corner('c2').z, r.lines()]; };
  r.hold({ studioWall: 'w1' });
  assert.deepEqual(to(-10), [91, 91, []]);
  assert.deepEqual(to(-30.06), [71, 71, ['Flush with wall']]);
  assert.deepEqual(to(-30.06, true), [70.9, 70.9, []]);
});

test('a wardrobe against a wall goes with it, as far as the wall can go', () => {
  const r = room(createStudio('bedroom'), wall('w1'), { x: 0, z: 30 });
  r.hold({ studioWall: 'w1' });
  r.to(...deep(30));
  assert.deepEqual([r.corner('c1').z, r.model.scene.wardrobes[0]!.z, r.told], [24, 60, ['rebuilt']]);
  r.to(...deep(400));
  assert.deepEqual([r.corner('c1').z, r.model.scene.wardrobes[0]!.z, r.why()], [226, 262, 'This door is wider than its wall. Make it narrower or the wall longer.']);
  r.end(true);
  assert.deepEqual([r.corner('c1').z, r.model.scene.wardrobes[0]!.z, r.steps.length], [-6, 30, 0], 'cancelled');
});

test('an opening moves along its wall and up it, each catching its own line', () => {
  const r = room(moveOpening2D(addOpening(createStudio('bedroom'), 'w2', 'socket')!, 'o3', 100, 110)!, { kind: 'opening', id: 'o3' });
  r.hold({ studioOpening: 'o3' });
  const to = (along: number, up: number, shift = false) => { const [x, y] = deep(along); r.to(x, y - up, shift); return [r.opening('o3'), r.lines(), r.why()]; };
  assert.deepEqual(to(20, 0), [{ offset: 120, sill: 110 }, [], undefined]);
  assert.deepEqual(to(81.05, 30), [{ offset: 181, sill: 140 }, ['Centred on the wall'], undefined]);
  assert.deepEqual(to(81.05, 0, true), [{ offset: 181.1, sill: 110 }, [], undefined]);
  assert.deepEqual(to(20, -110.05), [{ offset: 120, sill: 0 }, ['Aligned with opening'], undefined], 'level with the foot of the door');
  assert.deepEqual(to(150, 0)[2], 'Openings on one wall cannot overlap. Move one along the wall.');
});

test('a line that was caught is kept while it is within reach, along the wall and up it, though another has come nearer', () => {
  const sockets = [[100, 30], [100.1, 150], [200, 200], [260, 200.1], [300, 60]].map(([offset, sill], k) => ({ id: 'o' + (k + 1), wall: 'w1', kind: 'socket' as const, offset: offset!, sill: sill!, width: 8, height: 8 }));
  const r = room({ ...createStudio('bedroom'), openings: sockets }, { kind: 'opening', id: 'o5' });
  r.hold({ studioOpening: 'o5' });
  const to = (offset: number, sill: number) => { r.to(offset - 300, 60 - sill); return r.opening('o5'); };
  assert.deepEqual(to(100.07, 200.07), { offset: 100.1, sill: 200.1 }, 'the nearer line of each two');
  to(150, 100);
  assert.deepEqual(to(100, 200), { offset: 100, sill: 200 });
  assert.deepEqual(to(100.07, 200.07), { offset: 100, sill: 200 }, 'kept');
});

test('a ceiling shape reaches into the room and catches the wall opposite', () => {
  const r = room(boxed(), { kind: 'ceiling', id: 'k1' });
  r.hold('depth:');
  const to = (d: number, shift = false) => { r.to(...deep(d), shift); return [r.ceiling().depth, r.lines()]; };
  assert.deepEqual(to(30), [90, []]);
  assert.deepEqual(to(290.05), [350, ['Aligned', 'Aligned']]);
  assert.deepEqual(to(290.05, true), [350.1, []]);
});

test('the outer edge of a ceiling shape is lifted alone and catches the top of the door on its wall', () => {
  const r = room(boxOnTheDoorsWall(), { kind: 'ceiling', id: 'k1' });
  r.hold('tilt:');
  r.to(0, 15.05);
  assert.deepEqual([r.ceiling().edgeRise, r.ceiling().profile.map(p => p.y), r.lines()], [-15, [220, 220], ['Aligned with shape']]);
  r.to(0, 15.05, true);
  assert.deepEqual([r.ceiling().edgeRise!.toFixed(2), r.lines()], ['-15.05', []]);
  r.to(...deep(40));
  assert.equal(outerEdgeHeight(r.ceiling()), 220, 'a pointer that goes along the wall lifts nothing');
  r.to(0, 500);
  assert.equal(r.why(), 'Keep the outer edge at least 40 cm above the floor.');
});

test('a whole ceiling shape goes up, down and along its wall, no higher than the room, and catches a line each way', () => {
  const r = room(boxed(), { kind: 'ceiling', id: 'k1' }), to = (along: number, up: number) => { r.to(along, -up); return [r.ceiling().profile, r.lines()]; };
  r.hold({ studioCeiling: 'k1' });
  assert.deepEqual(to(-155.05, -20), [[{ t: 6, y: 200 }, { t: 96, y: 200 }], ['Aligned']], 'its side against the end of the wall');
  assert.deepEqual(to(0, 30), [[{ t: 161, y: 250 }, { t: 251, y: 250 }], []]);
  assert.deepEqual(to(0, 300), [[{ t: 161, y: 260 }, { t: 251, y: 260 }], []], 'the top of the room');
  const door = room(boxOnTheDoorsWall(), { kind: 'ceiling', id: 'k1' });
  door.hold({ studioCeiling: 'k1' });
  door.to(0, 15.05);
  assert.deepEqual([door.ceiling().profile.map(p => p.y), door.lines()], [[205, 205], ['Aligned with shape']], 'its underside level with the top of the door');
});

test('a pointer that hardly moves drags nothing', () => {
  const r = room(rectangleStudio(300, 200), wall('w1'));
  r.hold({ studioWall: 'w1' });
  r.to(2, 3);
  assert.deepEqual([r.told, r.dragKey(), r.end()], [[], null, false]);
});
