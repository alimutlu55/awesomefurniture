import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { readRoom, type RoomReading } from '../../src/checks/domain/practice/read-room';
import { drawPlan } from '../../src/room/domain/studio-draw';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { practiceDesign, type PracticeDesign } from '../helpers/practice-designs';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';

/** The room as an agent reads it: each wall's two rows of furniture from its left end, and exactly where it is free. */
const room = async (name: PracticeDesign) => readRoom(S, (await practiceDesign(name)).input);
const wall = (r: RoomReading, n: number, side?: 'back') => r.walls.find(w => w.wall === n && w.side === side)!;
const stretches = (list: readonly { from: number; to: number }[]) => list.map(q => [q.from, q.to]);
const row = (list: readonly { piece: number; from: number; to: number }[]) => list.map(q => [q.piece, q.from, q.to]);

test('the good kitchen: its two long walls are full, below and above', async () => {
  const r = await room('good-u-kitchen');
  for (const n of [2, 4]) assert.deepEqual([wall(r, n).freeAtFloor, wall(r, n).freeAtWallCabinets], [[], []], `wall ${n}`);
  assert.deepEqual(row(wall(r, 2).floorRow), [[5, 0, 110], [6, 110, 140], [7, 140, 200], [9, 200, 260], [10, 260, 336], [11, 336, 340]]);
  assert.deepEqual(row(wall(r, 2).wallRow), [[18, 0, 110], [19, 110, 140], [20, 140, 200], [21, 200, 260], [22, 260, 340]]);
});
test('a corner strip is closed, not free, and the row that turns is there by its side', async () => {
  const w = wall(await room('good-u-kitchen'), 1);
  assert.deepEqual([w.closed, w.freeAtFloor], [[[58, 63], [227, 232]], []]);
  assert.deepEqual(w.floorRow.map(q => [q.piece, q.from, q.to, q.sideOn ?? false]), [[17, 0, 58, true], [1, 63, 123, false], [2, 123, 183, false], [4, 183, 227, false], [5, 232, 290, true]]);
});
test('a piece’s own filler strip closes the wall beside it, on whichever side it is', () => {
  const P = (x: number, z: number) => ({ x, z }), { studio } = drawPlan(S, [P(0, 0), P(300, 0), P(300, 240), P(0, 240)], [], { thickness: 10, height: 260 }, () => null);
  const design: EditorDesign = { ...createEditorState(S), w: 60, h: 220 }, across = 300 - 10 - design.w;
  const beside = (side: 'left' | 'right', strips?: { left?: number; right?: number }) => wall(readRoom(S, { studio, pieces: [{ id: 1, name: 'Wardrobe', angle: 0, y: 0, z: 5 + design.d / 2,
    x: 5 + (side === 'left' ? 4 : across - 4) + design.w / 2, design: { ...design, ...(strips ? { wallStrips: strips } : {}) } }] }), 1);
  assert.deepEqual([beside('left').closed, stretches(beside('left').freeAtFloor)], [undefined, [[0, 4], [4 + design.w, 290]]], 'bare, the 4 cm are free');
  assert.deepEqual([beside('left', { left: 4 }).closed, stretches(beside('left', { left: 4 }).freeAtFloor)], [[[0, 4]], [[4 + design.w, 290]]]);
  assert.deepEqual([beside('right', { right: 4 }).closed, stretches(beside('right', { right: 4 }).freeAtFloor)], [[[286, 290]], [[0, 286 - design.w]]]);
});
test('a window and a door are in the wall by their own edges', async () => {
  const r = await room('good-u-kitchen');
  assert.deepEqual(wall(r, 1).openings, [{ opening: 1, kind: 'window', from: 95, to: 195, bottom: 95, top: 215 }]);
  assert.deepEqual(stretches(wall(r, 3).freeAtFloor), [[58, 105], [185, 232]]);
  assert.deepEqual(wall(r, 3).freeAtWallCabinets.map(q => q.facedBy), [[{ piece: 22, strip: 5 }], undefined], 'a closing strip at its end does not open');
  assert.deepEqual(wall(r, 1).freeAtWallCabinets.map(q => [q.from, q.to, q.facedBy]), [[35, 95, [{ piece: 24, strip: 5 }]], [195, 255, [{ piece: 18, strip: 5 }]]], 'the wall cabinets at the corners open into it');
  assert.deepEqual(wall(await room('u-kitchen'), 3).freeAtWallCabinets.map(q => q.facedBy), [[{ piece: 10, strip: 5 }], [{ piece: 11, strip: 5 }]], 'so do tall cabinets');
  assert.ok(wall(r, 3).freeAtFloor.every(q => q.width === q.to - q.from));
});
test('what is free says how high it stays clear: under a window sill, or to the ceiling', async () => {
  const w = wall(await room('bedroom-wall'), 1);
  assert.deepEqual(w.freeAtFloor.at(-1), { from: 120, to: 420, width: 300, clearTo: 90 });
  assert.deepEqual(stretches(w.freeFullHeight).slice(-2), [[120, 130], [290, 420]]);
});
test('the bad kitchen: two wall cabinets stand across the window, and the text shows both by the numbers', async () => {
  const w = wall(await room('u-kitchen'), 1);
  assert.deepEqual([w.openings[0]!.from, w.openings[0]!.to], [95, 195]);
  assert.deepEqual(row(w.wallRow).filter(q => q[0] === 15 || q[0] === 16), [[15, 0, 95], [16, 175, 270]]);
});
test('the work places: what the sink and hob stand on, the hood over the hob, the distances', async () => {
  const { input } = await practiceDesign('good-u-kitchen'), { work } = readRoom(S, input), at = (n: number) => input.pieces[n - 1]!;
  assert.deepEqual([work!.sinks, work!.hobs], [[{ piece: 3, on: 2 }], [{ piece: 8, on: 7, over: { piece: 20, gap: 68, hood: true } }]]);
  // From worktop to worktop, as the plan drawing and Design check measure it: 174 between the cabinets, 2 cm of top over each.
  assert.equal(work!.passage, 170);
  assert.ok(Math.abs(work!.sinkToHob! - Math.hypot(at(3).x - at(8).x, at(3).z - at(8).z)) < .06);
});
test('the room in front of a piece is read where it can be reached, never into the row it turns with', async () => {
  const r = await room('good-u-kitchen');
  assert.deepEqual([r.pieces[4]!.roomInFront, r.pieces[16]!.roomInFront], [174, 174]);
  assert.equal(r.pieces[7]!.roomInFront, undefined);
});
test('pieces are numbered as an action names them, and stand where they stand', async () => {
  const { input } = await practiceDesign('bedroom-wall'), r = readRoom(S, input);
  assert.deepEqual(r.pieces.map(p => p.piece), [1, 2, 3]);
  assert.ok(r.pieces.every((p, i) => Math.abs(p.x - input.pieces[i]!.x) < .06 && Math.abs(p.z - input.pieces[i]!.z) < .06));
});
test('a design with no room, and one with nothing in it', () => {
  const design = createKitchenDesign(S, 'base', 'base'), alone = readRoom(S, { pieces: [{ id: 7, name: 'Base', x: 0, y: 0, z: 0, angle: 0, design }] });
  assert.deepEqual([alone.walls, alone.pieces.length, alone.pieces[0]!.against, alone.pieces[0]!.roomInFront, alone.work], [[], 1, null, null, null]);
  assert.deepEqual(readRoom(S, { pieces: [] }), { walls: [], pieces: [], work: null });
});
test('a piece on the back of a wall between two rooms is in that face’s row, not in the front’s', () => {
  const P = (x: number, z: number) => ({ x, z }), size = { thickness: 10, height: 260 };
  const studio = drawPlan(S, [P(0, 0), P(800, 0), P(800, 400), P(0, 400)], [{ from: P(400, 0), to: P(400, 400) }], size, () => null).studio;
  const design = createKitchenDesign(S, 'base', 'base'), mid = studio.walls.find(w => { const a = studio.corners.find(c => c.id === w.a)!, b = studio.corners.find(c => c.id === w.b)!; return a.x === b.x && Math.abs(a.x - studio.corners.reduce((s, c) => s + c.x, 0) / studio.corners.length) < 1; })!;
  const end = (id: string) => studio.corners.find(c => c.id === id)!, a = end(mid.a), b = end(mid.b), x = a.x, z = (a.z + b.z) / 2, n = Number(mid.id.slice(1));
  const stood = [90, -90].map((angle, i) => readRoom(S, { studio, pieces: [{ id: 1, name: 'Base', x: x + (i ? -1 : 1) * (5 + design.d / 2), y: 0, z, angle, design }] }));
  const faces = stood.map(r => r.walls.filter(w => w.wall === n && w.floorRow.length).map(w => w.side ?? 'front'));
  assert.deepEqual(faces.flat().sort(), ['back', 'front']);
  assert.deepEqual(stood.map(r => [r.pieces[0]!.against, r.pieces[0]!.turn]), [[n, 90], [n, -90]]);
});
