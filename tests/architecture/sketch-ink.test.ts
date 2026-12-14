import test from 'node:test';
import assert from 'node:assert/strict';
import { readInk, type InkCornerOffer, type InkMeaning } from '../../src/domain/sketch/ink/ink-read';
import { inkShape, type InkPoint } from '../../src/domain/sketch/ink/ink-shape';
import { emptyDrawing, type SketchDrawing } from '../../src/domain/sketch/sketch-panels';
import { recognize } from '../../src/domain/sketch/sketch-recognize';
import type { CarcassCorner } from '../../src/domain/wardrobe/shape/piece-corners';

// Strokes as a hand draws them (docs/sketch.md#drawing-freely): unevenly paced, wobbling, a little past where they mean.
// World centimetres, y up; the view at 0.4 cm a screen pixel.
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
const hand = (points: InkPoint[], wobble = .6): InkPoint[] => points.map(p => ({ x: p.x + rnd() * wobble, y: p.y + rnd() * wobble }));
const line = (a: InkPoint, b: InkPoint): InkPoint[] => {
  const n = Math.max(4, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (2 + 3 * Math.abs(rnd()))));
  return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }));
};
const path = (...points: InkPoint[]) => points.slice(1).flatMap((p, i) => line(points[i]!, p).slice(i ? 1 : 0));
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 14): InkPoint[] =>
  Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; });
/** An outline up the left side, across the top and down the right, its top corners turned at `r` (0: sharp). */
const outline = (x0: number, x1: number, y0: number, y1: number, r = 0) => r
  ? [...line({ x: x0, y: y0 }, { x: x0, y: y1 - r }), ...arc(x0 + r, y1 - r, r, Math.PI, Math.PI / 2), ...line({ x: x0 + r, y: y1 }, { x: x1 - r, y: y1 }),
    ...arc(x1 - r, y1 - r, r, Math.PI / 2, 0), ...line({ x: x1, y: y1 - r }, { x: x1, y: y0 })]
  : path({ x: x0, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 }, { x: x1, y: y0 });

const offer = (blocked: Partial<Record<CarcassCorner, string>> = {}): (d: SketchDrawing) => InkCornerOffer =>
  () => ({ curve: 'circular', size: raw => Math.max(5, Math.min(40, Math.round(raw))), blocked: at => blocked[at] ?? null });
const OPTIONS = { scale: .4, tolerance: 2, reach: 4, corners: offer() };
const read = (points: InkPoint[], drawing: SketchDrawing, options = OPTIONS) => readInk(hand(points), drawing, options);
const drawn = (meaning: InkMeaning): SketchDrawing => { assert.equal(meaning.kind, 'drawing', meaning.said); return (meaning as { drawing: SketchDrawing }).drawing; };
const size = (d: SketchDrawing) => { const s = recognize(d).sketch; return s && [Math.round(s.w), Math.round(s.h)]; };

test('an outline drawn in one go is the frame: closed or open, either way round, started anywhere', () => {
  for (const stroke of [outline(0, 100, 0, 220), outline(0, 100, 0, 220).reverse(),
    [...outline(0, 100, 0, 220), ...line({ x: 100, y: 0 }, { x: 2, y: 1 })], path({ x: 50, y: 220 }, { x: 100, y: 220 }, { x: 100, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 220 }, { x: 48, y: 220 })]) {
    const meaning = read(stroke, emptyDrawing());
    assert.match(meaning.said, /^Frame/);
    assert.deepEqual(size(drawn(meaning)), [102, 220]);
    assert.ok(Number.isInteger(recognize(drawn(meaning)).sketch!.w), "whole centimetres");
  }
});

test('an outline with its top corners drawn curved curves them, as curved as drawn', () => {
  for (const r of [12, 25]) {
    const meaning = read(outline(0, 100, 0, 220, r), emptyDrawing()), d = drawn(meaning);
    assert.ok(recognize(d).sketch, 'still the frame');
    assert.equal(d.corners?.topLeft, true);
    assert.equal(d.corners?.topRight, true);
    assert.ok(Math.abs(d.corners!.r! - r) <= 3, `about ${r}: ${d.corners!.r}`);
    assert.match(meaning.said, /Curved corners/);
  }
  const square = drawn(read(outline(0, 100, 0, 220), emptyDrawing()));
  assert.equal(square.corners, undefined, 'sharp corners stay square');
});

test('a corner a workshop cannot curve stays square, and the reason is said', () => {
  const meaning = read(outline(0, 100, 0, 220, 20), emptyDrawing(), { ...OPTIONS, corners: offer({ topLeft: 'not on this piece' }) });
  const d = drawn(meaning);
  assert.equal(d.corners?.topLeft, undefined);
  assert.equal(d.corners?.topRight, true);
  assert.match((meaning as { note?: string }).note ?? '', /top left corner stays square: not on this piece/);
  const none = drawn(read(outline(0, 100, 0, 220, 20), emptyDrawing(), { ...OPTIONS, corners: () => null as unknown as InkCornerOffer }));
  assert.equal(none.corners, undefined, 'no corners where none are curved');
});

test('lines drawn one by one: the sides and top, a base, a shelf, an upright, and a line drawn on from a board', () => {
  let d = emptyDrawing();
  d = drawn(read(line({ x: 0, y: 0 }, { x: 0, y: 150 }), d));
  const longer = read(line({ x: .5, y: 152 }, { x: .3, y: 210 }), d);
  assert.match(longer.said, /made longer/);
  d = drawn(longer);
  assert.equal(d.panels.length, 1, 'drawn on from its end, the side is longer, not a second board');
  d = drawn(read(line({ x: 90, y: 0 }, { x: 90, y: 210 }), d));
  const top = read(line({ x: -2, y: 210 }, { x: 92, y: 211 }), d);
  assert.match(top.said, /^Frame/);
  d = drawn(top);
  const base = read(line({ x: 1, y: 8 }, { x: 89, y: 8 }), d);
  assert.equal(base.said, 'Base');
  d = drawn(base);
  const shelf = read(line({ x: 4, y: 120 }, { x: 86, y: 121 }), d);
  assert.equal(shelf.said, 'Shelf');
  d = drawn(shelf);
  const upright = read(line({ x: 45, y: 117 }, { x: 46, y: 12 }), d);
  assert.equal(upright.said, 'Upright');
  d = drawn(upright);
  assert.equal(recognize(d).cells.length, 3, 'three spaces, every one a rectangle');
});

test('doors drawn as a joiner draws them: a V hinged where it points, a slant, a second slant or a diamond for two', () => {
  const d = drawn(read(outline(0, 100, 0, 220), emptyDrawing()));
  const v = read(path({ x: 20, y: 180 }, { x: 80, y: 110 }, { x: 20, y: 40 }), d);
  assert.deepEqual(v.kind === 'front' && v.cell, { front: 'door', hinge: 'right' });
  const left = read(path({ x: 80, y: 180 }, { x: 20, y: 110 }, { x: 80, y: 40 }), d);
  assert.deepEqual(left.kind === 'front' && left.cell, { front: 'door', hinge: 'left' });
  const slant = read(line({ x: 15, y: 170 }, { x: 85, y: 60 }), d);
  assert.deepEqual(slant.kind === 'front' && slant.cell, { front: 'door' });
  const diamond = read(path({ x: 50, y: 190 }, { x: 85, y: 110 }, { x: 50, y: 30 }, { x: 15, y: 110 }, { x: 50, y: 188 }), d);
  assert.deepEqual(diamond.kind === 'front' && diamond.cell, { front: 'pair', hinge: undefined });
});

test('a scratch-out takes away the board it covers, else a curved corner, else the doors', () => {
  let d = drawn(read(outline(0, 100, 0, 220, 20), emptyDrawing()));
  d = drawn(read(line({ x: 3, y: 120 }, { x: 97, y: 120 }), d));
  const zigzag = (x: number, y: number) => Array.from({ length: 9 }, (_, k) => ({ x: x + (k % 2 ? 12 : -12), y: y + (k % 3 - 1) * 1.5 }));
  const shelf = read(path(...zigzag(60, 120)), d);
  assert.equal(shelf.said, 'Shelf taken out');
  assert.equal(drawn(shelf).panels.length, d.panels.length - 1);
  const corner = read(path(...zigzag(8, 212)), drawn(shelf));
  assert.equal(drawn(corner).corners?.topLeft, undefined);
  assert.equal(drawn(corner).corners?.topRight, true);
  const nothing = read(path(...zigzag(50, 60)), drawn(shelf));
  assert.equal(nothing.kind, 'none');
});

test('a curve across a corner afterwards curves it; drawn into the corner, it is square again', () => {
  const d = drawn(read(outline(0, 100, 0, 220), emptyDrawing()));
  const curved = drawn(read(arc(18, 202, 18, Math.PI, Math.PI / 2, 20), d));
  assert.equal(curved.corners?.topLeft, true);
  assert.ok(Math.abs(curved.corners!.r! - 18) <= 4, `about 18: ${curved.corners!.r}`);
  const square = read(path({ x: 0, y: 190 }, { x: 0, y: 220 }, { x: 30, y: 220 }), curved);
  assert.equal(drawn(square).corners, undefined);
});

test('a squiggle, or a stroke before there is a piece to put it in, changes nothing and says what can be drawn', () => {
  const d = drawn(read(outline(0, 100, 0, 220), emptyDrawing()));
  const squiggle = read(arc(50, 100, 6, 0, 9, 50), d);
  assert.equal(squiggle.kind, 'none');
  assert.match(squiggle.said, /Draw a line for a board/);
  assert.equal(read(path({ x: 10, y: 60 }, { x: 60, y: 10 }, { x: 10, y: -40 }), emptyDrawing()).kind, 'none');
});

test('the shape of a stroke: runs, bends and how curved, whatever the zoom', () => {
  for (const scale of [.1, .4, 1.2]) {
    const s = 1 / .4 * scale, shape = inkShape(hand(outline(0, 100 * s, 0, 220 * s, 20 * s), .3 * s), scale);
    assert.deepEqual(shape.runs.map(r => r.axis), ['v', 'h', 'v']);
    assert.ok(shape.bends.every(b => Math.abs(b.radius - 20 * s) <= 3 * s), `${scale}: ${shape.bends.map(b => b.radius)}`);
  }
});
