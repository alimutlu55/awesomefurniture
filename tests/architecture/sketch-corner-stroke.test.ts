import test from 'node:test';
import assert from 'node:assert/strict';
import { readCornerStroke, type CornerStroke, type StrokePoint } from '../../src/ideas/domain/sketch/sketch-corner-stroke';

// A frame 100 wide, 230 high, its base 10 above the floor (a plinth frame's sides run on down to it).
const frame = { x0: 0, x1: 100, bottom: 10, y1: 230, floor: 0 };
/** A quarter circle of `r` drawn from the side to the top (or base) across the corner at (x, y), heading dx, dy inward,
 * `off` centimetres in from the boards' outer faces, with a hand's `wobble`. */
const curve = (x: number, y: number, dx: number, dy: number, r: number, off = 0, wobble = 0): StrokePoint[] => Array.from({ length: 25 }, (_, k) => {
  const a = (k / 24) * Math.PI / 2, w = k % 2 ? wobble : -wobble;
  return { x: x + dx * (off + r - r * Math.sin(a) + w), y: y + dy * (off + r - r * Math.cos(a)) };
});
const roundAt = (stroke: CornerStroke | null): [string, number] | null => stroke?.kind === 'round' ? [stroke.at, Math.round(stroke.r * 10) / 10] : null;

test('a curve drawn across a corner, side to top or back, rounds it at the size it is drawn', () => {
  assert.deepEqual(roundAt(readCornerStroke(curve(0, 230, 1, -1, 15), frame, 2)), ['topLeft', 15]);
  assert.deepEqual(roundAt(readCornerStroke(curve(100, 230, -1, -1, 20).reverse(), frame, 2)), ['topRight', 20]);
  assert.deepEqual(roundAt(readCornerStroke(curve(100, 10, -1, 1, 12), frame, 2)), ['bottomRight', 12]);
});

test('drawn as a hand draws: a little off the boards, wobbling, or past them into the piece', () => {
  for (const stroke of [curve(0, 230, 1, -1, 15, -2), curve(0, 230, 1, -1, 15, 1), curve(0, 230, 1, -1, 15, 0, 1),
    [...curve(0, 230, 1, -1, 15), { x: 18, y: 227 }]]) {
    const read = roundAt(readCornerStroke(stroke, frame, 2));
    assert.equal(read?.[0], 'topLeft');
    assert.ok(Math.abs(read![1] - 15) <= 4, `about 15 cm: ${read![1]}`);
  }
});

test('a line traced down the side, round the corner and along the top in one go rounds that corner', () => {
  const traced = [{ x: 0, y: 130 }, { x: 0, y: 190 }, ...curve(0, 230, 1, -1, 18).slice(1, -1), { x: 60, y: 230 }, { x: 95, y: 230 }];
  assert.deepEqual(roundAt(readCornerStroke(traced, frame, 2)), ['topLeft', 18]);
});

test('a bottom corner drawn where a plinth frame\'s sides end is read as that corner', () => {
  assert.equal(readCornerStroke(curve(0, 0, 1, 1, 12), frame, 2)?.at, 'bottomLeft');
});

test('a line drawn into the square corner makes it square', () => {
  assert.deepEqual(readCornerStroke([{ x: 0, y: 210 }, { x: 0, y: 230 }, { x: 20, y: 230 }], frame, 2), { kind: 'square', at: 'topLeft' });
});

test('lines that are not a corner are not read as one: a board, a straight slanted drag (a front), one too large', () => {
  assert.equal(readCornerStroke([{ x: 0, y: 120 }, { x: 100, y: 120 }], frame, 2), null);
  assert.equal(readCornerStroke([{ x: 1.8, y: 190 }, { x: 25, y: 209 }, { x: 48, y: 228.2 }], frame, 2), null);
  assert.equal(readCornerStroke([{ x: 0, y: 190 }, { x: 8, y: 228 }, { x: 10, y: 230 }], frame, 2), null);
  assert.equal(readCornerStroke(curve(0, 230, 1, -1, 60), frame, 2), null);
});

test('a stroke begun on a board by a corner and curving across is shown as a corner being drawn', () => {
  assert.deepEqual(readCornerStroke(curve(0, 230, 1, -1, 20).slice(0, 15), frame, 2), { kind: 'drawing', at: 'topLeft' });
});
