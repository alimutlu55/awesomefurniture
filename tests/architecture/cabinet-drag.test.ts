// A whole piece carried by the pointer: which way it goes on the floor, along its wall or by one axis, how exactly, what it
// catches, and what the picture shows of it on the way (the wall it stands at, the gaps beside it, its shadow). The room, its
// rules and what the pieces catch are the real ones.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry.js';
import { wallLine, type Studio } from '../../src/design/domain/studio/studio';
import { flushAgainst } from '../../src/room/domain/studio/studio-placement';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createCabinetDrag } from '../../src/editor/presentation/cabinet-drag.js';
import { createInteractionState } from '../../src/editing/presentation/interaction-state.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { editsOf } from '../helpers/edits';

interface Seen { from?: 'above' | 'level'; hung?: 'facing' | 'at the side'; beside?: number; y?: number; edgeOn?: boolean; room?: boolean; offFloor?: boolean }
type At = { shiftKey?: boolean; altKey?: boolean; touch?: boolean };

/** A piece 100 wide on the open floor, or a wall unit `hung` on a wall that faces the picture or stands at its side; another
 * `beside` centimetres to the right of it. A centimetre across the picture is four pixels, one up is four; seen from
 * `above` one towards the picture is two down, and beside a wall one across. `edgeOn`: seen along the wall that faces the picture. */
function piece(axis: 'floor' | 'x' | 'y' | 'z', { from = 'above', hung, beside, y = hung ? 140 : 0, edgeOn = false, room = !!hung, offFloor = false }: Seen = {}) {
  const state = { ...hung ? createKitchenDesign(PLATFORM_STUDIO, 'upper') : createEditorState(PLATFORM_STUDIO), w: 100, h: hung ? 72 : 200, d: hung ? 35 : 60, n: 1 };
  const studio = room ? rectangleStudio(600, 400) : undefined, start = { x: 0, z: 0, angle: 0, ...hung ? flushAgainst(studio!, wallThat(studio!, hung), 200, state) : {} };
  const model = createEditorModel(PLATFORM_STUDIO, { wardrobes: [{ id: 1, name: 'A', y, ...start, state },
    ...beside === undefined ? [] : [{ id: 2, name: 'B', x: 100 + beside, y, z: 0, angle: 0, state: structuredClone(state) }]] as never,
    ...studio ? { studio } : {}, activeWardrobe: 1, nextWardrobeId: 3 });
  const one = model.activeCabinet(), group = new THREE.Group(), shadow = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ opacity: .4 })), { history, steps } = editsOf(model);
  shadow.userData.floorShadow = shadow.material.opacity; group.add(shadow, new THREE.Object3D());
  group.position.set(one.x, one.y || 0, one.z); group.rotation.y = one.angle * Math.PI / 180; group.updateMatrixWorld(true);
  const shown = { gaps: null as string[] | null, wall: null as object | null, closed: 0 }, view = { inside: false, offFloor }, interaction = createInteractionState() as { wardrobeGesture: { follows: boolean } | null };
  const tilt = from === 'above' ? 2 : 0, across = edgeOn ? .1 : 4, near = hung ? 1 : 0;
  const drag = createCabinetDrag({
    studioCtx: PLATFORM_STUDIO, model, interactionState: interaction, history, dom: {}, camera: { camRelease() {} }, cameraState: { el: from === 'above' ? 1 : .1 },
    resources: { cv: { style: {} } }, inspector: { inside: () => view.inside, hidePop: () => { shown.closed++; } }, renderState: { Gr: group, hits: [] },
    picking: { screenPoint: (p: THREE.Vector3) => ({ x: p.x * across + p.z * near, y: p.z * tilt - p.y * 4 }), cast: () => null,
      groundPoint: (e: { clientX: number; clientY: number }) => view.offFloor ? null : { x: e.clientX / 4, z: e.clientY / 2 } },
    sceneCommands: createSceneCommands(() => model.scene, { studioCtx: PLATFORM_STUDIO, checkpoint() {}, report() {} }), cabinetGeometry: createCabinetGeometry(PLATFORM_STUDIO, () => model.scene.wardrobes),
    callbacks: { cancelMovement() {}, wallGuide: (line: object | null) => { shown.wall = line; }, assist: (sides: string[] | null) => { shown.gaps = sides; } },
  } as unknown as Parameters<typeof createCabinetDrag>[0]);
  const at = (clientX: number, clientY: number, { touch = false, ...held }: At = {}) => ({ clientX, clientY, pointerType: touch ? 'touch' : 'mouse', shiftKey: false, altKey: false, ...held }) as unknown as PointerEvent;
  drag.beginWardrobeDrag(at(0, 0), axis);
  /** Where the piece is with the pointer that many pixels from where it took hold. */
  const to = (x: number, y: number, held?: At) => { drag.moveWardrobeFromPointer(at(x, y, held)); const w = model.activeCabinet(); return [w.x, w.y || 0, w.z].map(round); };
  /** Another width, as an edit of its own. */
  const type = (w: number) => { history.checkpoint(); model.activeCabinet().state.w = w; };
  return { to, type, drag, model, group, shadow, steps, shown, view, interaction };
}

const round = (n: number) => Math.round(n * 1000) / 1000 + 0, tenth = (n: number) => Math.round(n * 10) / 10 + 0;
/** The wall whose face looks at the picture, or the one at its left side. */
const wallThat = (studio: Studio, side: 'facing' | 'at the side') => studio.walls.find(w => { const { nx, nz } = wallLine(studio, w)!; return side === 'facing' ? nz > .9 : nx > .9; })!.id;

test('seen from above a piece on the floor stays under the pointer, to the millimetre; with Shift exactly there', () => {
  const p = piece('floor');
  assert.deepEqual([p.to(4, 2), p.shown.closed], [[0, 0, 0], 0], 'a tap may tremble');
  assert.deepEqual(p.to(41, 21), [10.3, 0, 10.5]);
  assert.deepEqual(p.to(41, 21, { shiftKey: true }), [10.25, 0, 10.5]);
  assert.deepEqual([p.to(1, 0), p.shown.closed], [[.3, 0, 0], 1], 'once it goes it follows back too');
  assert.equal(p.interaction.wardrobeGesture!.follows, true, 'the view may follow');
  p.to(200, 0); p.drag.finishWardrobeDrag();
  assert.equal(p.steps.length, 1);
});
test('a finger moves a piece only once it has gone ten pixels', () => {
  const p = piece('floor');
  assert.deepEqual([p.to(9, 0, { touch: true }), p.to(12, 0, { touch: true })], [[0, 0, 0], [3, 0, 0]]);
});
test('seen level with the floor it goes by how far a centimetre goes on the screen', () => {
  const p = piece('floor', { from: 'level' });
  assert.deepEqual(p.to(40, 6), [10, 0, -40], 'into the room nothing shows, so the pointer goes the steepest way it may');
  assert.equal(p.interaction.wardrobeGesture!.follows, false);
  const q = piece('floor', { offFloor: true });
  assert.deepEqual([q.to(40, 20), q.interaction.wardrobeGesture!.follows], [[10, 0, 10], false], 'where the pointer is over no floor too');
  const r = piece('floor');
  r.to(40, 20); r.view.offFloor = true; r.to(48, 20);
  assert.equal(r.interaction.wardrobeGesture!.follows, false, 'also once it leaves the floor on the way');
});
test('a handle moves it by its own axis alone', () => {
  assert.deepEqual(piece('x').to(40, 33), [10, 0, 0]);
  assert.deepEqual(piece('y').to(33, -40), [0, 10, 0]);
  assert.deepEqual(piece('z').to(33, 40), [0, 0, 20]);
  assert.deepEqual(piece('z', { from: 'level' }).to(40, 33), [0, 0, 60], 'one that shows no way on the screen goes by the pointer’s way across');
});
test('a wall unit goes along its wall and up it, whichever way the wall faces; a wall seen edge on only lets it up and down', () => {
  /** How far it went across the picture, up, and towards it. */
  const went = (seen: Seen, x: number, y: number) => {
    const p = piece('floor', { hung: 'facing', from: 'level', ...seen }), { x: x0, y: y0, z: z0 } = p.model.activeCabinet(), to = p.to(x, y);
    return [to[0]! - x0, to[1]! - y0!, to[2]! - z0].map(tenth);
  };
  assert.deepEqual(went({}, 40, -20), [10, 5, 0]);
  assert.deepEqual(went({ edgeOn: true }, 40, -20), [0, 5, 0]);
  assert.deepEqual(went({ hung: 'at the side' }, 20, -20), [0, 5, 20]);
  assert.deepEqual(went({ from: 'above' }, 40, 20), [10, 0, 10], 'seen from above it goes across the floor');
});

test('it catches the piece beside it within a few pixels, holds it, and lets it go; not with Alt or Shift, and only once it has left', () => {
  const p = piece('floor', { beside: 20 });
  assert.deepEqual(p.to(74, 0), [20, 0, 0], '1.5 from it');
  assert.deepEqual(p.to(68, 0), [20, 0, 0], 'held');
  assert.deepEqual(p.to(60, 0), [15, 0, 0]);
  assert.deepEqual(p.to(74, 0, { altKey: true }), [18.5, 0, 0]);
  assert.deepEqual(p.to(74, 0, { shiftKey: true }), [18.5, 0, 0]);
  const hung = piece('floor', { hung: 'facing', from: 'level' }), wall = hung.model.activeCabinet();
  hung.model.scene.wardrobes.push({ ...structuredClone(wall), id: 2, x: wall.x + 200, y: 150 });
  assert.equal(hung.to(0, -38)[1], 150, 'a wall unit catches the level of another');
  const near = piece('floor', { beside: 1.5 });
  assert.deepEqual(near.to(5, 0), [1.3, 0, 0], 'it began on the line: free until it has once gone farther than the catch');
  const finger = piece('floor', { beside: 20 });
  assert.deepEqual([finger.to(68, 0, { touch: true }), piece('floor', { beside: 20 }).to(68, 0)], [[20, 0, 0], [17, 0, 0]], 'a finger catches from farther');
});

test('the gaps shown are those it moves along', () => {
  const gaps = (axis: Parameters<typeof piece>[0], seen?: Seen) => { const p = piece(axis, seen); p.to(40, 30); return p.shown.gaps!.join(' '); };
  assert.equal(gaps('floor'), 'left right back front');
  assert.equal(gaps('floor', { hung: 'facing', from: 'level' }), 'left right top bottom back front');
  assert.equal(gaps('floor', { y: 40 }), 'left right top bottom back front', 'raised off the floor');
  assert.deepEqual([gaps('x'), gaps('y'), gaps('z')], ['left right', 'top bottom', 'back front']);
});
test('the wall it stands against shows as the line of its back, without drawing it there', () => {
  const p = piece('floor', { room: true }), { studio } = p.model.scene;
  const { x, z } = flushAgainst(studio!, wallThat(studio!, 'facing'), 200, p.model.activeCabinet().state)!;
  p.to(x * 4, z * 2);
  assert.deepEqual(p.shown.wall, { a: { x: x - 50, z: z - 30 }, b: { x: x + 50, z: z - 30 } });
  p.to(x * 4, z * 2, { shiftKey: true });
  assert.equal(p.shown.wall, null, 'with Shift nothing is looked for');
  p.to(x * 4, (z + 120) * 2);
  assert.equal(p.shown.wall, null, 'away from it');
  const side = piece('x', { room: true });
  side.to(40, 0);
  assert.equal(side.shown.wall, null);
});
test('the piece is drawn where it is, and its shadow stays on the floor', () => {
  const p = piece('y');
  p.to(0, -80);
  assert.deepEqual([p.group.position.toArray(), Math.round(p.shadow.position.y * 1000) / 1000], [[0, 20, 0], -19.88]);
  assert.equal(p.group.children[1]!.position.y, 0);
});

test('a part of it chosen on the way puts it back; with nothing held a move does nothing', () => {
  const p = piece('floor');
  p.to(40, 0);
  p.view.inside = true;
  assert.deepEqual([p.to(80, 0), p.interaction.wardrobeGesture, p.shown.gaps, p.steps], [[0, 0, 0], null, null, []]);
  assert.deepEqual(p.to(80, 0), [0, 0, 0]);
});
test('a turn that is given up, or turned nothing, leaves a size typed meanwhile as the one step it was', () => {
  for (const cancel of [true, false]) {
    const p = piece('floor'), handle = { classList: { add() {} }, setAttribute() {} } as unknown as HTMLElement;
    p.drag.finishWardrobeDrag(true);
    p.drag.beginRotation(undefined as never, handle);
    p.type(120);
    p.drag.finishRotation(cancel);
    assert.deepEqual([p.model.activeCabinet().state.w, p.steps.length], [120, 1], cancel ? 'given up' : 'turned nothing');
  }
});
