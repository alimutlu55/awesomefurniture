import test from 'node:test';
import assert from 'node:assert/strict';
import { readCornerStroke, type StrokePoint } from '../../src/domain/sketch/sketch-corner-stroke';

// A frame 100 wide, 230 high, its base 10 above the floor (a plinth frame's sides run on down to it).
const frame = { x0: 0, x1: 100, bottom: 10, y1: 230, floor: 0 };
/** A quarter circle of `r` drawn from the side to the top (or base) across the corner at (x, y), heading dx, dy inward. */
const curve = (x: number, y: number, dx: number, dy: number, r: number): StrokePoint[] => Array.from({ length: 13 }, (_, k) => {
  const a = (k / 12) * Math.PI / 2;
  return { x: x + dx * (r - r * Math.sin(a)), y: y + dy * (r - r * Math.cos(a)) };
});

test('a curve drawn across a corner, side to top, rounds it at the size where it leaves the boards', () => {
  assert.deepEqual(readCornerStroke(curve(0, 230, 1, -1, 15), frame, 2), { kind: 'round', at: 'topLeft', r: 15 });
  assert.deepEqual(readCornerStroke(curve(100, 230, -1, -1, 20).reverse(), frame, 2), { kind: 'round', at: 'topRight', r: 20 });
  assert.deepEqual(readCornerStroke(curve(100, 10, -1, 1, 12), frame, 2), { kind: 'round', at: 'bottomRight', r: 12 });
});

test('a bottom corner drawn where a plinth frame\'s sides end is read as that corner', () => {
  assert.equal(readCornerStroke(curve(0, 0, 1, 1, 12), frame, 2)?.at, 'bottomLeft');
});

test('a line drawn into the square corner makes it square', () => {
  assert.deepEqual(readCornerStroke([{ x: 0, y: 210 }, { x: 0, y: 230 }, { x: 20, y: 230 }], frame, 2), { kind: 'square', at: 'topLeft' });
});

test('lines that are not a corner are not read as one: a board, a lopsided stroke, one too large', () => {
  // A shelf drawn across the piece.
  assert.equal(readCornerStroke([{ x: 0, y: 120 }, { x: 100, y: 120 }], frame, 2), null);
  // Far along one board and barely along the other.
  assert.equal(readCornerStroke([{ x: 0, y: 190 }, { x: 8, y: 228 }, { x: 10, y: 230 }], frame, 2), null);
  // Past half the piece's width.
  assert.equal(readCornerStroke(curve(0, 230, 1, -1, 60), frame, 2), null);
});

test('a stroke begun on a board by a corner and heading across is shown as a corner being drawn', () => {
  assert.deepEqual(readCornerStroke(curve(0, 230, 1, -1, 15).slice(0, 7), frame, 2), { kind: 'drawing', at: 'topLeft' });
});
