import test from 'node:test';
import assert from 'node:assert/strict';
import { levelOnEdge, MEASURE_LEAST, offEdge, offSurface, pointMeasure, rulerMarks, straightened, type Point3 } from '../../src/domain/geometry/space-measure';

test('a measure between two points is the straight length between them, to the millimetre', () => {
  assert.equal(pointMeasure({ x: 0, y: 0, z: 0 }, { x: 30, y: 40, z: 0 }).length, 50);
  assert.equal(pointMeasure({ x: 10, y: 5, z: 2 }, { x: 10, y: 5, z: 60.04 }).length, 58);
  assert.ok(pointMeasure({ x: 0, y: 0, z: 0 }, { x: .2, y: 0, z: 0 }).length < MEASURE_LEAST, 'a drag that went nowhere is no measure');
});

test('an end that is nearly level or plumb with its start is made so; one that is not stays where it was put', () => {
  const near = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= 1;
  const from = { x: 10, y: 50, z: 0 };
  assert.deepEqual(straightened(from, { x: 80, y: 50.6, z: 0 }, near), { x: 80, y: 50, z: 0 }, 'a width is measured level');
  assert.deepEqual(straightened(from, { x: 10.4, y: 120, z: 0 }, near), { x: 10, y: 120, z: 0 }, 'a height is measured plumb');
  assert.deepEqual(straightened(from, { x: 80, y: 90, z: 0 }, near), { x: 80, y: 90, z: 0 }, 'a diagonal stays a diagonal');
  assert.deepEqual(straightened(from, { x: 10.3, y: 50, z: 0 }, near), { x: 10.3, y: 50, z: 0 }, 'never onto its own start');
});

test('an end is made straight only where that keeps it on its surface or its edge', () => {
  const from = { x: 0, y: 0, z: 10 }, floor = { x: 0, y: 1, z: 0 }, end = { x: 200, y: 0.4, z: 10.3 };
  // On a floor: level along the room, never lifted off the floor.
  const onFloor = (c: Point3) => offSurface(c, { x: 200, y: 0.4, z: 0 }, floor) < .05;
  assert.deepEqual(straightened(from, end, (c, e) => Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z) <= 1 && onFloor(c)), { x: 200, y: 0.4, z: 10 });
  // On an edge that runs up: it may slide along the edge, not off it.
  const a = { x: 60, y: 0, z: 0 }, b = { x: 60, y: 200, z: 0 };
  assert.deepEqual(straightened({ x: 0, y: 80, z: 0 }, { x: 60, y: 81, z: 0 }, c => offEdge(c, a, b) < .05), { x: 60, y: 80, z: 0 });
  assert.equal(offEdge({ x: 60, y: 250, z: 0 }, a, b), 50, 'past its end a point is off the edge');
});

test('the ruler reads finer the closer a measure is seen, and its ends carry no mark', () => {
  const far = rulerMarks(300, 1), close = rulerMarks(30, 12), closest = rulerMarks(3, 80);
  assert.deepEqual(far.slice(0, 5).map(m => m.at), [10, 20, 30, 40, 50], 'across the room: every ten centimetres');
  assert.deepEqual([far[4]!.size, far[9]!.size, far[0]!.size], [1, 2, 0], 'a middle mark at 50, a long one at 100');
  assert.equal(far.at(-1)!.at, 290);
  assert.deepEqual(close.slice(0, 3).map(m => m.at), [1, 2, 3], 'near: every centimetre');
  assert.ok(Math.abs(closest[0]!.at - .1) < 1e-9, 'closest: every millimetre');
  assert.ok(rulerMarks(2000, 40).length <= 240, 'never more marks than can be read');
  assert.ok(Math.abs(rulerMarks(100, 3, true)[0]!.at - 2.54) < 1e-9, 'in inches the marks stand on inches');
});

test('a point on an edge is level with the start only along the way the edge runs', () => {
  const from = { x: 0, y: 80, z: 60 }, a = { x: 70, y: 0, z: 60 }, b = { x: 70, y: 200, z: 60 };
  assert.equal(levelOnEdge(from, { x: 70, y: 80, z: 60 }, a, b), true, 'on an edge that runs up: at the start\'s height');
  assert.equal(levelOnEdge(from, { x: 70, y: 84, z: 60 }, a, b), false, 'on the same face is not enough: the edge does not run that way');
});
