import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readInk, type InkCornerOffer, type InkMeaning, type InkOptions } from '../../src/domain/sketch/ink/ink-read';
import { inkShape, type InkPoint } from '../../src/domain/sketch/ink/ink-shape';
import { emptyDrawing, markSpace, type SketchDrawing } from '../../src/domain/sketch/sketch-panels';
import { recognize } from '../../src/domain/sketch/sketch-recognize';
import type { CarcassCorner } from '../../src/domain/wardrobe/shape/piece-corners';
import strokes from '../helpers/hand-strokes.cjs';

// Sketch is drawn freely and put right afterwards (docs/sketch.md#drawing-freely). Every stroke here is one a hand makes
// (tests/helpers/hand-strokes.cjs): paced leg by leg, sampled as a screen samples it (a quick stroke is a few points far
// apart, its corners cut), leaning, bowed, drifting, with a tick where the pen goes down and lifts. Each thing a person
// draws is drawn many times over, slowly and quickly, with a finger on a phone and with a mouse, and must read the same.
type Px = { x: number; y: number };
const { hand, outline, oval, scratch, quarter } = strokes as {
  hand(points: Px[], options?: Record<string, unknown>): Px[]; outline(box: Record<string, number>, options?: Record<string, unknown>): Px[];
  oval(cx: number, cy: number, rx: number, ry: number, options?: Record<string, unknown>): Px[]; scratch(x: number, y: number, w: number, options?: Record<string, unknown>): Px[];
  quarter(corner: Px, from: Px, to: Px, steps?: number): Px[];
};

/** A screen: centimetres to a pixel, a finger or a mouse. Screen pixels are y down, the drawing's centimetres y up. */
interface Screen { readonly name: string; readonly scale: number; readonly touch: boolean; readonly hz: number }
const PHONE: Screen = { name: 'phone', scale: .75, touch: true, hz: 60 }, DESKTOP: Screen = { name: 'desktop', scale: .4, touch: false, hz: 125 };
const SCREENS = [PHONE, DESKTOP], PACES = ['slow', 'steady', 'quick', 'dash'] as const, SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const world = (points: Px[], s: Screen): InkPoint[] => points.map(p => ({ x: p.x * s.scale, y: -p.y * s.scale }));

const offer = (blocked: readonly CarcassCorner[] = ['bottomLeft', 'bottomRight']): (d: SketchDrawing) => InkCornerOffer =>
  () => ({ curve: 'circular', size: raw => Math.max(2, Math.min(60, Math.round(raw))), blocked: at => blocked.includes(at) ? 'not here' : null });
const options = (s: Screen, more: Partial<InkOptions> = {}): InkOptions => ({ scale: s.scale, touch: s.touch, corners: offer(), frame: { w: [20, 600], h: [40, 300] }, ...more });
const draw = (points: Px[], drawing: SketchDrawing, s: Screen, more: Partial<InkOptions> = {}) => readInk(world(points, s), drawing, options(s, more));
const drawn = (meaning: InkMeaning, why = ''): SketchDrawing => { assert.equal(meaning.kind, 'drawing', `${why} ${meaning.said}`); return (meaning as { drawing: SketchDrawing }).drawing; };
/** A hand's ways with a stroke, from a seed: how much it leans, bows, drifts and ticks. */
const ways = (seed: number, s: Screen, pace: string, more: Record<string, unknown> = {}) =>
  ({ seed, pace, hz: s.hz, lean: (seed % 7 - 3) * 1.3, bow: (seed % 4 - 1.5) * .012, wobble: s.touch ? 2.2 : 1.4, hook: seed % 3 ? 0 : 6, flow: [0, .15, .3][seed % 3], ...more });
/** Nothing in a piece but what a tree of rectangular spaces has: no board that stops in mid air or stands outside. */
function whole(d: SketchDrawing, why: string) {
  const seen = recognize(d);
  assert.ok(seen.sketch, `${why}: a piece`);
  assert.deepEqual([...seen.roles.values()].filter(r => r === 'loose' || r === 'outside'), [], `${why}: every board is part of the piece`);
  assert.deepEqual(seen.problems, [], `${why}: nothing to put right`);
  return seen;
}

// A piece drawn on the screen: 230 × 370 px, on a phone about 172 × 277 cm.
const BOX = { left: 70, right: 300, top: 110, bottom: 480 };
const frame = (s: Screen) => drawn(draw(hand(outline(BOX, { open: true }), { seed: 3, hz: s.hz }), emptyDrawing(60), s));
/** Screen pixels of a point in the piece: `u` across from its left, `v` down from its top, each 0..1. */
const at = (u: number, v: number): Px => ({ x: BOX.left + u * (BOX.right - BOX.left), y: BOX.top + v * (BOX.bottom - BOX.top) });

test('an outline drawn in one go is the piece: a box or a ∩, either way round, begun anywhere, slowly or in a dash', () => {
  for (const s of SCREENS) for (const pace of PACES) for (const seed of SEEDS) for (const open of [true, false]) {
    const why = `${s.name} ${pace} #${seed} ${open ? '∩' : 'box'}`;
    const way = { open, sloppy: .04, seed, gap: (seed % 5 - 2) * 9, reverse: seed % 2 === 0, startAt: !open && seed % 4 === 0 ? .4 : 0 };
    const meaning = draw(hand(outline(BOX, way), ways(seed, s, pace)), emptyDrawing(60), s), d = drawn(meaning, why), sketch = whole(d, why).sketch!;
    assert.ok(Math.abs(sketch.w - 230 * s.scale) <= 26 * s.scale && Math.abs(sketch.h - 370 * s.scale) <= 34 * s.scale, `${why}: the size drawn, ${sketch.w} × ${sketch.h}`);
    assert.ok(Number.isInteger(sketch.w) && Number.isInteger(sketch.h), `${why}: whole centimetres`);
    assert.equal(d.panels.length, 4, `${why}: its sides, top and base, nothing else`);
    assert.equal(d.corners, undefined, `${why}: corners turned by hand stay square`);
    assert.equal(d.marks.length, 0, `${why}: no doors, nothing inside`);
    assert.match(meaning.said, /^\d+ × \d+ cm$/, why);
  }
});

test('an outline drawn with its corners curved curves them, as curved as drawn; a circle is as curved as a piece can be', () => {
  for (const s of SCREENS) for (const pace of ['slow', 'steady', 'quick']) for (const seed of SEEDS) for (const r of pace === 'quick' ? [60, 85] : [45, 60, 85]) {
    const why = `${s.name} ${pace} #${seed} r${r}`, open = seed % 2 === 0, all = !open && seed % 3 === 0;
    const pts = hand(outline(BOX, { open, sloppy: .02, seed, r: { tl: r, tr: r, ...(all ? { br: r, bl: r } : {}) } }), ways(seed, s, pace, { flow: .1, lean: (seed % 5 - 2) * .8 }));
    const meaning = draw(pts, emptyDrawing(60), s), d = drawn(meaning, why);
    whole(d, why);
    assert.ok(d.corners?.topLeft && d.corners.topRight, `${why}: both top corners curved, ${JSON.stringify(d.corners)} ${meaning.said}`);
    assert.ok(!d.corners.bottomLeft && !d.corners.bottomRight, `${why}: a corner that cannot be curved stays square`);
    const want = Math.min(60, r * s.scale);
    assert.ok(Math.abs(d.corners.r! - want) <= Math.max(4, .4 * want), `${why}: about ${want} cm, got ${d.corners.r}`);
    assert.match(meaning.said, /Curved corners \d+ cm/, why);
    if (all) assert.match((meaning as { note?: string }).note ?? '', /bottom corners stay square/, why);
  }
  for (const s of SCREENS) for (const seed of SEEDS) {
    const why = `${s.name} oval #${seed}`;
    const d = drawn(draw(hand(oval(190, 300, 105 + seed, 150 + seed * 3, { from: seed, clockwise: seed % 2 === 0 }), { seed, pace: seed % 2 ? 'steady' : 'quick', hz: s.hz }), emptyDrawing(60), s), why);
    whole(d, why);
    assert.ok(d.corners?.topLeft && d.corners.topRight, `${why}: round at the top`);
  }
  const none = drawn(draw(hand(outline(BOX, { open: true, r: { tl: 60, tr: 60 } }), { seed: 2 }), emptyDrawing(60), PHONE, { corners: () => null }));
  assert.equal(none.corners, undefined, 'no curved corners where the workshop makes none');
});

test('lines drawn one by one, in any order, short of each other or past, make the piece once two sides stand under a top', () => {
  const { left: L, right: R, top: T, bottom: B } = BOX;
  for (const s of SCREENS) for (const pace of PACES) for (const seed of SEEDS) {
    const why = `${s.name} ${pace} #${seed}`, k = (n: number) => ((seed * 7 + n * 13) % 9 - 4) * 4;
    const lines: Record<string, Px[]> = {
      left: [{ x: L + k(1) / 2, y: B + k(2) }, { x: L + k(3) / 2, y: T + k(4) }], right: [{ x: R + k(5) / 2, y: T + k(6) }, { x: R + k(7) / 2, y: B + k(8) }],
      top: [{ x: L + k(9), y: T + k(10) / 2 }, { x: R + k(11), y: T + k(12) / 2 }], bottom: [{ x: R + k(13), y: B + k(14) / 2 }, { x: L + k(15), y: B + k(16) / 2 }],
    };
    const order = [['left', 'top', 'right', 'bottom'], ['left', 'right', 'top'], ['bottom', 'left', 'right', 'top'], ['top', 'left', 'right', 'bottom']][seed % 4]!;
    let d = emptyDrawing(60), made = -1;
    order.forEach((name, i) => {
      const meaning = draw(hand(lines[name]!, ways(seed + i, s, pace)), d, s);
      if (meaning.kind === 'drawing') d = meaning.drawing;
      else assert.match(meaning.said, /there already/, `${why}: ${name} drawn on a piece that has it changes nothing`);
      if (made < 0 && recognize(d).sketch) made = i;
    });
    const sketch = whole(d, why).sketch!;
    assert.equal(made, order.indexOf('top') >= 2 ? order.indexOf('top') : 2, `${why}: the piece is made by the line that completes two sides under a top`);
    assert.ok(Math.abs(sketch.w - 230 * s.scale) <= 30 * s.scale && Math.abs(sketch.h - 370 * s.scale) <= 36 * s.scale, `${why}: the size drawn, ${sketch.w} × ${sketch.h}`);
    assert.equal(d.panels.length, 4, `${why}: its sides, top and base, nothing else`);
    assert.equal(d.corners, undefined, why);
  }
});

test('a line drawn in a piece is a board right across the space it is in, however far short or past it is drawn', () => {
  for (const s of SCREENS) for (const pace of PACES) for (const seed of SEEDS) {
    const why = `${s.name} ${pace} #${seed}`, slip = (n: number) => ((seed * 5 + n * 11) % 7 - 3) / 100 * 4;
    let d = frame(s);
    // A shelf drawn short of both sides, or past them; an upright from it down, past the bottom or short of it.
    const shelf = draw(hand([at(.02 + slip(1), .42), at(.98 + slip(2), .42 + slip(3) / 3)], ways(seed, s, pace)), d, s);
    assert.equal(shelf.said, 'Shelf', why);
    d = drawn(shelf, why);
    const upright = draw(hand([at(.5, .44 + slip(4)), at(.5 + slip(5) / 3, .93 + slip(6))], ways(seed + 1, s, pace)), d, s);
    assert.equal(upright.said, 'Upright', why);
    d = drawn(upright, why);
    const seen = whole(d, why);
    assert.equal(seen.cells.length, 3, `${why}: three spaces`);
    assert.equal(d.panels.length, 6, `${why}: one board a line`);
    // A short line still says which space it is across: a shelf in the lower left one, drawn over its middle third.
    const short = draw(hand([at(.14, .7), at(.36, .7)], ways(seed + 2, s, pace)), d, s);
    assert.equal(short.said, 'Shelf', why);
    assert.equal(whole(drawn(short, why), why).cells.length, 4, why);
  }
});

test('a line across two bays crosses both; one across most of one bay stays in it', () => {
  for (const s of SCREENS) for (const seed of SEEDS) {
    let d = frame(s);
    d = drawn(draw(hand([at(.5, .03), at(.5, .95)], ways(seed, s, 'steady')), d, s));
    const both = drawn(draw(hand([at(.04, .5), at(.97, .5)], ways(seed, s, 'steady')), d, s));
    assert.equal(whole(both, `#${seed} both`).cells.length, 4);
    const one = drawn(draw(hand([at(.04, .5), at(.62, .5)], ways(seed, s, 'steady')), d, s));
    assert.equal(whole(one, `#${seed} one`).cells.length, 3);
  }
});

test('a line drawn about the middle of a space lands in its middle; one drawn again is that board', () => {
  for (const s of SCREENS) for (const seed of SEEDS) {
    const start = frame(s), space = recognize(start).cells[0]!.rect, mid = -(space.y0 + space.y1) / 2 / s.scale + (seed % 5 - 2) * 2;
    const d = drawn(draw(hand([{ x: at(.03, 0).x, y: mid }, { x: at(.97, 0).x, y: mid + 2 }], ways(seed, s, 'steady', { lean: 0 })), start, s)), seen = recognize(d);
    const [a, b] = seen.cells.map(c => c.rect.y1 - c.rect.y0);
    assert.ok(Math.abs(a! - b!) < .11, `${s.name} #${seed}: the two spaces alike, ${a} and ${b}`);
    for (const again of [[{ x: at(.1, 0).x, y: mid }, { x: at(.9, 0).x, y: mid }], [at(0, .3), at(0, .8)], [at(.2, 0), at(.8, 0)]]) {
      const meaning = draw(hand(again, ways(seed, s, 'steady', { lean: 0 })), d, s);
      assert.deepEqual([meaning.kind, meaning.said], ['none', 'That board is there already.'], `${s.name} #${seed}`);
    }
  }
});

test('what a space holds stays with the larger part of it, as much as still fits', () => {
  const s = PHONE, start = frame(s), space = recognize(start).cells[0]!;
  const d = markSpace(start, space.rect, { fill: 'shelves', count: 20, front: 'pair' });
  const split = whole(drawn(draw(hand([at(.03, .4), at(.97, .4)], { seed: 4 }), d, s)), 'a shelf through shelves');
  const [upper, lower] = [...split.cells].sort((a, b) => b.rect.y0 - a.rect.y0);
  assert.deepEqual([upper!.cell.fill, upper!.cell.front], ['empty', 'open']);
  assert.deepEqual([lower!.cell.fill, lower!.cell.front], ['shelves', 'pair']);
  assert.ok(lower!.cell.count! < 20 && lower!.cell.count! >= 1, `as many as fit: ${lower!.cell.count}`);
});

test('a curve drawn across a corner of the piece curves it, as curved as drawn; never a board, never a door', () => {
  for (const s of SCREENS) for (const pace of ['slow', 'steady', 'quick', 'dash']) for (const seed of SEEDS) for (const r of [40, 70]) {
    const why = `${s.name} ${pace} #${seed} r${r}`, right = seed % 2 === 0, x = right ? BOX.right : BOX.left, dir = right ? -1 : 1;
    const from = { x: x + (seed % 3 - 1) * 3, y: BOX.top + r }, to = { x: x + dir * r, y: BOX.top + (seed % 5 - 2) * 2 }, corner = { x, y: BOX.top };
    const arc = [from, ...quarter(corner, from, to), to];
    const meaning = draw(hand(seed % 4 < 2 ? arc : arc.reverse(), { seed, pace, hz: s.hz, wobble: 1.5, hook: seed % 3 ? 0 : 4 }), frame(s), s), d = drawn(meaning, why);
    assert.equal(d.panels.length, 4, `${why}: no board`);
    assert.equal(d.marks.length, 0, `${why}: no door`);
    assert.deepEqual([!!d.corners?.topLeft, !!d.corners?.topRight], [!right, right], `${why}: that corner`);
    assert.ok(Math.abs(d.corners!.r! - r * s.scale) <= Math.max(5, .35 * r * s.scale), `${why}: about ${r * s.scale} cm, got ${d.corners!.r}`);
  }
  const bottom = draw(hand([{ x: BOX.left, y: BOX.bottom - 50 }, ...quarter({ x: BOX.left, y: BOX.bottom }, { x: BOX.left, y: BOX.bottom - 50 }, { x: BOX.left + 50, y: BOX.bottom }), { x: BOX.left + 50, y: BOX.bottom }], { seed: 2 }), frame(PHONE), PHONE);
  assert.deepEqual([bottom.kind, bottom.said], ['none', 'The bottom corners stay square on this piece.']);
});

test('what cannot be a board changes nothing and is no error: a slanted line, a squiggle, a loop in a space, a line beside the piece', () => {
  for (const s of SCREENS) for (const seed of SEEDS) {
    const d = frame(s), why = `${s.name} #${seed}`;
    const tries: Px[][] = [
      [at(.15, .2), at(.85, .75)], [at(.8, .15), at(.2, .6)],
      oval(at(.5, .5).x, at(.5, .5).y, 40, 30, { from: seed }),
      outline({ left: at(.2, 0).x, right: at(.8, 0).x, top: at(0, .3).y, bottom: at(0, .7).y }, { seed }),
      [{ x: BOX.right + 60, y: BOX.top + 40 }, { x: BOX.right + 60, y: BOX.bottom - 40 }],
      [at(.3, .4), at(.34, .44), at(.3, .47)],
    ];
    for (const [i, points] of tries.entries()) {
      const meaning = draw(hand(points, { seed, hz: s.hz, pace: seed % 2 ? 'steady' : 'quick' }), d, s);
      assert.equal(meaning.kind, 'none', `${why} try ${i}: ${meaning.said}`);
      assert.doesNotMatch(meaning.said, /error|wrong|cannot|stops short/i, why);
    }
    for (const points of [[{ x: 60, y: 300 }, { x: 240, y: 120 }], oval(150, 200, 22, 18, { from: seed })]) {
      const meaning = draw(hand(points, { seed, hz: s.hz }), emptyDrawing(60), s);
      assert.equal(meaning.kind, 'none', `${why} before a piece: ${meaning.said}`);
    }
  }
});

test('a scratch-out takes away the board it covers, else a curved corner; an outline is never a scratch-out', () => {
  for (const s of SCREENS) for (const seed of SEEDS) {
    const why = `${s.name} #${seed}`;
    let d = drawn(draw(hand(outline(BOX, { open: true, r: { tl: 60, tr: 60 } }), { seed: 2, hz: s.hz }), emptyDrawing(60), s));
    d = drawn(draw(hand([at(.03, .5), at(.97, .5)], { seed, hz: s.hz }), d, s));
    const shelf = draw(hand(scratch(at(.6, .5).x, at(.6, .5).y, 60, { seed }), { seed, pace: 'quick', hz: s.hz }), d, s);
    assert.equal(shelf.said, 'Shelf taken out', why);
    assert.equal(drawn(shelf).panels.length, 4, why);
    const corner = drawn(draw(hand(scratch(BOX.left + 14, BOX.top + 14, 50, { seed }), { seed, pace: 'quick', hz: s.hz }), drawn(shelf), s), why);
    assert.deepEqual([corner.corners?.topLeft, corner.corners?.topRight], [undefined, true], why);
    assert.equal(draw(hand(scratch(at(.5, .25).x, at(.5, .25).y, 50, { seed }), { seed, pace: 'quick', hz: s.hz }), drawn(shelf), s).kind, 'none', why);
  }
});

test('a frame drawn larger or smaller than a piece can be is made the nearest size it can be built at', () => {
  const s: Screen = { ...PHONE, scale: 1.4 }, meaning = draw(hand(outline(BOX, { open: true }), { seed: 5 }), emptyDrawing(60), s), sketch = recognize(drawn(meaning)).sketch!;
  assert.ok(Math.abs(sketch.w - 322) <= 3 && sketch.h === 300, `${sketch.w} × ${sketch.h}`);
  assert.match((meaning as { note?: string }).note ?? '', /nearest size it can be built at/);
});

test('the shape of a stroke is the same whatever the zoom', () => {
  for (const scale of [.1, .4, 1.2]) {
    const shape = inkShape(hand(outline(BOX, { open: true, r: { tl: 60, tr: 60 } }), { seed: 9 }).map(p => ({ x: p.x * scale, y: -p.y * scale })), scale);
    assert.deepEqual(shape.runs.map(r => r.axis), ['v', 'h', 'v']);
    assert.ok(shape.bends.every(b => Math.abs(b.radius / scale - 60) <= 14), `${scale}: ${shape.bends.map(b => b.radius / scale)}`);
  }
});
