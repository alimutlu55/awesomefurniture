import test from 'node:test';
import assert from 'node:assert/strict';
import { MEASURE_OFF, measureAxes, measureSpace, type Point3 } from '../../src/domain/geometry/space-measure';

/** A box-shaped space from (0,0,0) to (w,h,d), open where a side is left out: how far a ray inside it goes. */
function box(w: number, h: number, d: number, open: readonly string[] = []) {
  return (origin: Point3, direction: Point3): number | null => {
    const hits: [string, number][] = [];
    if (direction.x > 0) hits.push(['right', (w - origin.x) / direction.x]);
    if (direction.x < 0) hits.push(['left', -origin.x / direction.x]);
    if (direction.y > 0) hits.push(['top', (h - origin.y) / direction.y]);
    if (direction.y < 0) hits.push(['bottom', -origin.y / direction.y]);
    if (direction.z > 0) hits.push(['front', (d - origin.z) / direction.z]);
    if (direction.z < 0) hits.push(['back', -origin.z / direction.z]);
    const [side, distance] = hits.sort((a, b) => a[1] - b[1])[0]!;
    return open.includes(side) ? null : distance;
  };
}

test('a tap on the back of a compartment gives its clear width and its clear height', () => {
  const measures = measureSpace({ x: 20, y: 50, z: 0 }, { x: 0, y: 0, z: 1 }, box(70.9, 108.3, 58));
  assert.deepEqual(measures.map(m => m.length), [70.9, 108.3]);
  const [width, height] = measures;
  assert.deepEqual([width!.from.x, width!.to.x, width!.from.y, width!.from.z], [0, 70.9, 50, MEASURE_OFF], 'the width runs side to side through the tap, just off the back');
  assert.deepEqual([height!.from.y, height!.to.y, height!.from.x], [0, 108.3, 20]);
});

test('a tap on a floor or a shelf measures the two ways the room runs; a wall, across and up', () => {
  assert.deepEqual(measureAxes({ x: 0, y: 1, z: 0 }), [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }]);
  const [across, up] = measureAxes({ x: 1, y: 0, z: 0 });
  assert.deepEqual(up, { x: 0, y: 1, z: 0 });
  assert.ok(Math.abs(Math.abs(across!.z) - 1) < 1e-9 && Math.abs(across!.x) < 1e-9, 'across a wall that faces along x is along z');
  assert.deepEqual(measureSpace({ x: 100, y: 0, z: 40 }, { x: 0, y: 1, z: 0 }, box(360, 250, 320)).map(m => m.length), [360, 320]);
});

test('a way that is open on one side gives no measure: only what stands between two things is measured', () => {
  const measures = measureSpace({ x: 20, y: 50, z: 0 }, { x: 0, y: 0, z: 1 }, box(70, 100, 58, ['top']));
  assert.deepEqual(measures.map(m => m.length), [70], 'the width only: nothing closes the height');
  assert.deepEqual(measureSpace({ x: 20, y: 50, z: 0 }, { x: 0, y: 0, z: 1 }, box(70, 100, 58, ['top', 'left'])), []);
});

test('a slanted surface is measured along itself, to the millimetre', () => {
  const normal = { x: Math.SQRT1_2, y: 0, z: Math.SQRT1_2 }, measures = measureSpace({ x: 50, y: 50, z: 50 }, normal, () => 12.3456);
  assert.deepEqual(measures.map(m => m.length), [24.7, 24.7]);
});

test('a measure between two points is the straight length between them, to the millimetre', async () => {
  const { pointMeasure, MEASURE_LEAST } = await import('../../src/domain/geometry/space-measure');
  assert.equal(pointMeasure({ x: 0, y: 0, z: 0 }, { x: 30, y: 40, z: 0 }).length, 50);
  assert.equal(pointMeasure({ x: 10, y: 5, z: 2 }, { x: 10, y: 5, z: 60.04 }).length, 58);
  assert.ok(pointMeasure({ x: 0, y: 0, z: 0 }, { x: .2, y: 0, z: 0 }).length < MEASURE_LEAST, 'a drag that went nowhere is no measure');
});

test('an end that is nearly level or plumb with its start is made so; one that is not stays where it was put', async () => {
  const { straightened } = await import('../../src/domain/geometry/space-measure');
  const near = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= 1;
  const from = { x: 10, y: 50, z: 0 };
  assert.deepEqual(straightened(from, { x: 80, y: 50.6, z: 0 }, near), { x: 80, y: 50, z: 0 }, 'a width is measured level');
  assert.deepEqual(straightened(from, { x: 10.4, y: 120, z: 0 }, near), { x: 10, y: 120, z: 0 }, 'a height is measured plumb');
  assert.deepEqual(straightened(from, { x: 80, y: 90, z: 0 }, near), { x: 80, y: 90, z: 0 }, 'a diagonal stays a diagonal');
  assert.deepEqual(straightened(from, { x: 10.3, y: 50, z: 0 }, near), { x: 10.3, y: 50, z: 0 }, 'never onto its own start');
});
