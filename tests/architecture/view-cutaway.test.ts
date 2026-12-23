// What gives way to the view (room/domain/view-cutaway.ts): the walls the camera stands behind, what hangs on them or
// stands tall against them, whatever is between the camera and the piece being worked on, and, in a plan of several
// rooms, the walls and pieces between the camera and the room in view.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { wallLine, type Studio } from '../../src/design/domain/studio/studio';
import { SEE_OVER, viewCutaway, type CutawayView, type ViewBody } from '../../src/room/domain/view-cutaway';

// 4 × 3.2 m: w1 at the back (z = 0), w2 on the right, w3 at the front (z = 320), w4 on the left.
const room = rectangleStudio(400, 320);
const ref = (id: string, family = 'cabinet') => ({ family, id });
/** A piece with its back against a wall, `along` cm from the wall's corner a. */
function against(studio: Studio, wallId: string, along: number, id: string, size: Partial<ViewBody> = {}): ViewBody {
  const w = studio.walls.find(x => x.id === wallId)!, line = wallLine(studio, w)!, depth = size.depth ?? 58, out = w.thickness / 2 + depth / 2;
  return { key: ref(id), x: line.a.x + line.ux * along + line.nx * out, z: line.a.z + line.uz * along + line.nz * out, y: 0, angle: line.angle,
    width: 60, depth, height: 86, blocks: true, ...size };
}
const free = (id: string, x: number, z: number, size: Partial<ViewBody> = {}): ViewBody =>
  ({ key: ref(id), x, z, y: 0, angle: 0, width: 60, depth: 58, height: 86, blocks: true, ...size });
const cut = (bodies: readonly ViewBody[], view: CutawayView, studio: Studio = room) => viewCutaway(studio, bodies, view);
const gone = (bodies: readonly ViewBody[], view: CutawayView, studio: Studio = room) => cut(bodies, view, studio).pieces.map(p => p.key.id).sort();
const why = (bodies: readonly ViewBody[], view: CutawayView, id: string, studio: Studio = room) => cut(bodies, view, studio).pieces.find(p => p.key.id === id)?.why;

// Looking in from in front of the room, from above; from the left; from inside.
const front: CutawayView = { eye: { x: 0, y: 320, z: 900 }, focus: { x: 0, z: 160 } };
const left: CutawayView = { eye: { x: -900, y: 320, z: 160 }, focus: { x: 0, z: 160 } };
const inside: CutawayView = { eye: { x: 0, y: 150, z: 160 }, focus: { x: 0, z: 20 } };

test('the walls the camera stands behind lower, the others stand', () => {
  assert.deepEqual(cut([], front).walls, ['w3']);
  assert.deepEqual(cut([], left).walls, ['w4']);
  assert.deepEqual(cut([], { eye: { x: -900, y: 320, z: 900 }, focus: { x: 0, z: 160 } }).walls, ['w3', 'w4'], 'past a corner: both');
  assert.deepEqual(cut([], inside).walls, [], 'from inside the room every wall stands');
});
test('a wall kept for the selection stands, and a free-standing wall lowers only for a chosen piece behind it', () => {
  assert.deepEqual(cut([], { ...front, keep: 'w3' }).walls, []);
  const partition: Studio = { ...room, corners: [...room.corners, { id: 'p', x: -50, z: 200 }, { id: 'q', x: 50, z: 200 }],
    walls: [...room.walls, { id: 'screen', a: 'q', b: 'p', thickness: 10, height: 260 }] };
  // From behind the screen's room side, inside the room.
  assert.deepEqual(cut([], { eye: { x: 0, y: 150, z: 300 }, focus: { x: 0, z: 100 } }, partition).walls, []);
  // With a piece behind the screen chosen, the screen is in the way of it and lowers; kept for editing, it stands.
  const chest = free('chest', 0, 100);
  assert.deepEqual(cut([chest], { eye: { x: 0, y: 150, z: 300 }, subject: chest.key }, partition).walls, ['screen']);
  assert.deepEqual(cut([chest], { eye: { x: 0, y: 150, z: 300 }, subject: chest.key, keep: 'screen' }, partition).walls, []);
});
test('what hangs on a lowered wall is cut away with it; what hangs on a standing wall stays', () => {
  const bodies = [against(room, 'w3', 100, 'near', { y: 142, height: 70, depth: 35 }), against(room, 'w1', 100, 'far', { y: 142, height: 70, depth: 35 })];
  assert.deepEqual(gone(bodies, front), ['near']);
  assert.equal(why(bodies, front, 'near'), 'wall');
  assert.deepEqual(gone(bodies, inside), []);
});
test('against a lowered wall a piece taller than a person sees over gives way, a low one stays', () => {
  const bodies = [against(room, 'w3', 100, 'fridge', { height: 215 }), against(room, 'w3', 200, 'base'), against(room, 'w3', 300, 'sofa', { width: 200, depth: 90, height: 80 })];
  assert.ok(215 > SEE_OVER && 86 < SEE_OVER);
  assert.deepEqual(gone(bodies, front), ['fridge']);
  assert.equal(why(bodies, front, 'fridge'), 'wall');
});
test('a piece that only stands beside a lowered wall, its side to it, stays', () => {
  // A corner unit of the back run: its back is to w1, its side touches w4.
  const corner = against(room, 'w1', 30, 'corner', { height: 215 });
  assert.deepEqual(gone([corner], left), []);
});
test('what rests on a piece follows it: a hob stays with its unit, and goes when the unit goes', () => {
  const base = against(room, 'w3', 200, 'base'), hob = { ...against(room, 'w3', 200, 'hob', { depth: 52, height: 2 }), y: 90 };
  const sink = { ...against(room, 'w3', 200, 'sink', { depth: 50, height: 30 }), y: 90 };
  assert.deepEqual(gone([base, hob, sink], front), [], 'on a low unit it stays, though it stands off the floor against a lowered wall');
  const tall = against(room, 'w3', 100, 'tower', { height: 140 }), top = { ...against(room, 'w3', 100, 'top', { height: 60 }), y: 140 };
  assert.deepEqual(gone([tall, top], front), ['top', 'tower']);
  assert.equal(why([tall, top], front, 'top'), 'carried');
});
test('the piece being worked on never gives way, nor what it stands on, nor what stands on it', () => {
  const unit = against(room, 'w3', 100, 'unit', { y: 142, height: 70, depth: 35 });
  assert.deepEqual(gone([unit], { ...front, subject: unit.key }), []);
  const tall = against(room, 'w3', 100, 'tower', { height: 140 }), top = { ...against(room, 'w3', 100, 'top', { height: 60 }), y: 140 };
  assert.deepEqual(gone([tall, top], { ...front, subject: top.key }), []);
  assert.deepEqual(gone([tall, top], { ...front, subject: tall.key }), []);
});
test('whatever stands between the camera and the selected piece gives way, of any family; beside the line of sight it stays', () => {
  const subject = against(room, 'w1', 200, 'subject', { width: 100, height: 200 });
  const island = free('island', 0, 200, { width: 180, depth: 90, height: 120 });
  const sofa: ViewBody = { ...free('sofa', 0, 260, { width: 200, depth: 90, height: 110 }), key: ref('sofa', 'furnishing') };
  const aside = free('aside', 160, 200, { height: 200 });
  const rug: ViewBody = { ...free('rug', 0, 150, { width: 200, depth: 140, height: 1 }), key: ref('rug', 'furnishing'), blocks: false };
  // Level with the piece, from inside the room.
  const view: CutawayView = { eye: { x: 0, y: 100, z: 310 }, focus: { x: 0, z: 29 }, subject: subject.key };
  assert.deepEqual(gone([subject, island, sofa, aside, rug], view), ['island', 'sofa']);
  assert.equal(why([subject, island, sofa, aside, rug], view, 'island'), 'sight');
  assert.equal(cut([subject, island, sofa], view).pieces.find(p => p.key.id === 'sofa')!.key.family, 'furnishing');
});
test('with nothing selected the pieces in the room stay where the camera can see over or round them', () => {
  const island = free('island', 0, 160, { width: 180, depth: 90, height: 120 }), wardrobe = against(room, 'w1', 200, 'wardrobe', { width: 200, height: 240 });
  assert.deepEqual(gone([island, wardrobe], front), []);
  assert.deepEqual(gone([island, wardrobe], inside), []);
});
test('a room without walls: only the line of sight to the selected piece counts', () => {
  const subject = free('subject', 0, 0, { height: 200 }), blocker = free('blocker', 0, 150, { height: 200 });
  assert.deepEqual(viewCutaway(undefined, [subject, blocker], { eye: { x: 0, y: 100, z: 500 }, subject: subject.key }).pieces.map(p => p.key.id), ['blocker']);
  assert.deepEqual(viewCutaway(undefined, [subject, blocker], { eye: { x: 0, y: 100, z: 500 } }), { walls: [], pieces: [] });
});

// Two rooms side by side, 3 × 3 m each: A on the left, B on the right, a dividing wall between them that faces A.
const corners = [['a', -300, 0], ['b', 0, 0], ['c', 300, 0], ['d', 300, 300], ['e', 0, 300], ['f', -300, 300]] as const;
const walls = [['a1', 'a', 'b'], ['b1', 'b', 'c'], ['b2', 'c', 'd'], ['b3', 'd', 'e'], ['a3', 'e', 'f'], ['a4', 'f', 'a'], ['divider', 'b', 'e']] as const;
const flat: Studio = { template: 'custom', openings: [], corners: corners.map(([id, x, z]) => ({ id, x, z })),
  walls: walls.map(([id, a, b]) => ({ id, a, b, thickness: 12, height: 260 })) };
/** Looking across room A into room B, from outside on the left. */
const acrossA: CutawayView = { eye: { x: -900, y: 200, z: 150 }, focus: { x: 150, z: 150 } };

test('in a plan of several rooms the walls between the camera and the room in view lower, whichever way they face', () => {
  assert.deepEqual([...cut([], acrossA, flat).walls].sort(), ['a4', 'divider'], 'the outer wall, and the divider though the camera faces its room side');
  assert.deepEqual(cut([], { ...acrossA, focus: { x: -150, z: 150 } }, flat).walls, ['a4'], 'looking at room A the divider stands behind it');
  const fromB: CutawayView = { eye: { x: 900, y: 200, z: 150 }, focus: { x: 150, z: 150 } };
  assert.deepEqual(cut([], fromB, flat).walls, ['b2'], 'from the other side only the outer wall of the room in view');
});
test('a piece in a room between the camera and the room in view gives way where it blocks the view; pieces of the room in view stay', () => {
  const wardrobe = free('wardrobe', -150, 150, { width: 60, depth: 200, height: 240 }), stool = free('stool', -150, 20, { width: 40, depth: 40, height: 45 });
  const bed = free('bed', 150, 150, { width: 160, depth: 200, height: 60 }), tall = free('tall', 200, 150, { height: 220 });
  const bodies = [wardrobe, stool, bed, tall];
  assert.deepEqual(gone(bodies, acrossA, flat), ['wardrobe']);
  assert.equal(why(bodies, acrossA, 'wardrobe', flat), 'room');
  assert.deepEqual(gone(bodies, { ...acrossA, focus: { x: -150, z: 150 } }, flat), [], 'looking at its own room it stays');
});
test('the selected piece decides the room in view, wherever the camera is aimed', () => {
  const bed = free('bed', 150, 150, { width: 160, depth: 200, height: 60 });
  assert.deepEqual([...cut([bed], { ...acrossA, focus: { x: -150, z: 150 }, subject: bed.key }, flat).walls].sort(), ['a4', 'divider']);
});
