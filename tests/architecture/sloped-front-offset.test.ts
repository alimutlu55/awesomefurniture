import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { insetPolygon, type Point2 } from '../../src/domain/geometry/polygon-offset';
import { roundedRectangle } from '../../src/domain/drawings/board-shape';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { defaultMaterials } from '../../src/domain/materials/configured-materials';
import { buildModel } from '../../src/domain/engine/build-model';
import { LIFT_FITTING_ENTRY } from '../../src/domain/hardware/kitchen-hardware';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

const approx = (actual: number, expected: number, eps = 1e-6, msg?: string) => {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg ?? 'mismatch'}: got ${actual}, expected ${expected}`);
};

/** Perpendicular distance from point P to the infinite line through A and B. */
function pointToLineDist(p: Point2, a: Point2, b: Point2): number {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

function signedArea(pts: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

test('polygon offset · rectangular door inset matches exact stile and rail widths for both CCW and CW winding', () => {
  const ccw: Point2[] = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 200 }, { x: 0, y: 200 }];
  const inCcw = insetPolygon(ccw, 6.5, 8.0);
  assert.equal(inCcw.length, 4);
  approx(inCcw[0]!.x, 6.5); approx(inCcw[0]!.y, 8.0);
  approx(inCcw[1]!.x, 43.5); approx(inCcw[1]!.y, 8.0);
  approx(inCcw[2]!.x, 43.5); approx(inCcw[2]!.y, 192.0);
  approx(inCcw[3]!.x, 6.5); approx(inCcw[3]!.y, 192.0);

  const cw = [...ccw].reverse();
  const inCw = insetPolygon(cw, 6.5, 8.0);
  assert.equal(inCw.length, 4);
  approx(Math.abs(signedArea(inCw)), Math.abs(signedArea(inCcw)), 1e-6, 'CW and CCW produce identical inner area');
});

test('polygon offset · 45° falling and rising sloped doors maintain exact perpendicular rail and stile widths everywhere', () => {
  const stile = 6.5, rail = 6.5;

  // Falling 45° slope (left-top 200 -> right-top 150): naive (±x, ±y) shift collapsed the left corner to 0 mm rail!
  const falling: Point2[] = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 150 }, { x: 0, y: 200 }];
  const inFall = insetPolygon(falling, stile, rail);
  assert.equal(inFall.length, 4);
  assert.ok(signedArea(inFall) > 0, 'inner polygon preserves CCW positive orientation');
  for (let i = 0; i < 4; i++) {
    const a = falling[i]!, b = falling[(i + 1) % 4]!;
    const ia = inFall[i]!, ib = inFall[(i + 1) % 4]!;
    const expected = Math.abs(b.x - a.x) <= 1e-6 ? stile : rail;
    approx(pointToLineDist(ia, a, b), expected, 1e-6, `falling edge ${i} start perpendicular distance`);
    approx(pointToLineDist(ib, a, b), expected, 1e-6, `falling edge ${i} end perpendicular distance`);
  }

  // Rising 45° slope (left-top 150 -> right-top 200).
  const rising: Point2[] = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 200 }, { x: 0, y: 150 }];
  const inRise = insetPolygon(rising, stile, rail);
  assert.equal(inRise.length, 4);
  for (let i = 0; i < 4; i++) {
    const a = rising[i]!, b = rising[(i + 1) % 4]!;
    const ia = inRise[i]!, ib = inRise[(i + 1) % 4]!;
    const expected = Math.abs(b.x - a.x) <= 1e-6 ? stile : rail;
    approx(pointToLineDist(ia, a, b), expected, 1e-6, `rising edge ${i} start perpendicular distance`);
    approx(pointToLineDist(ib, a, b), expected, 1e-6, `rising edge ${i} end perpendicular distance`);
  }
});

test('polygon offset · pitched attic pentagon door with asymmetric stile/rail widths offsets every edge accurately', () => {
  const stile = 8.0, rail = 5.0;
  const pentagon: Point2[] = [
    { x: 0, y: 0 },
    { x: 60, y: 0 },
    { x: 60, y: 160 },
    { x: 30, y: 195 },
    { x: 0, y: 160 },
  ];
  const inner = insetPolygon(pentagon, stile, rail);
  assert.equal(inner.length, 5);
  assert.ok(signedArea(inner) > 0, 'positive inner area');
  for (let i = 0; i < 5; i++) {
    const a = pentagon[i]!, b = pentagon[(i + 1) % 5]!;
    const ia = inner[i]!, ib = inner[(i + 1) % 5]!;
    const expected = Math.abs(b.x - a.x) <= 1e-6 ? stile : rail;
    approx(pointToLineDist(ia, a, b), expected, 1e-6, `pentagon edge ${i} start distance`);
    approx(pointToLineDist(ib, a, b), expected, 1e-6, `pentagon edge ${i} end distance`);
  }
});

/** Whether any two edges of a closed outline that do not share a corner cross. */
function crossesItself(p: readonly Point2[]): boolean {
  const n = p.length, cross = (a: Point2, b: Point2, c: Point2) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = p[i]!, b = p[(i + 1) % n]!, c = p[j]!, d = p[(j + 1) % n]!;
    if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true;
  }
  return false;
}

test('polygon offset · a rounded front keeps a clean frame: no crossing where the frame is wider than the corner, no narrowing stile', () => {
  const tight = roundedRectangle(0, 50, 0, 200, [{ at: '11', curve: 'round', r: 3 }, { at: '01', curve: 'round', r: 3 }]);
  const inTight = insetPolygon(tight, 7, 7);
  assert.equal(crossesItself(inTight), false, 'a 3 cm corner under a 7 cm frame closes up to a corner');
  approx(Math.max(...inTight.map(p => p.x)), 43, 1e-6, 'stile inner edge');
  approx(Math.max(...inTight.map(p => p.y)), 193, 1e-6, 'rail inner edge');

  const round = roundedRectangle(0, 50, 0, 200, [{ at: '11', curve: 'round', r: 10 }]);
  const inRound = insetPolygon(round, 7, 9);
  assert.equal(crossesItself(inRound), false);
  // The stile keeps its 7 cm right up to where the corner starts (190 cm), not tapering over the door's height.
  for (const y of [20, 100, 180, 189]) {
    const onStile = inRound.filter(p => p.x > 40).reduce((best, p) => Math.abs(p.y - y) < Math.abs(best.y - y) ? p : best);
    const xs = inRound.filter(p => Math.abs(p.y - onStile.y) < 1e-9).map(p => p.x);
    if (xs.length) assert.ok(Math.max(...xs) >= 43 - 0.05, `stile at ${y} cm stays 7 cm wide (inner edge ${Math.max(...xs)})`);
  }
  const right = inRound.filter(p => p.y > 9.5 && p.y < 185);
  assert.ok(right.filter(p => p.x > 25).every(p => Math.abs(p.x - 43) < 0.05), 'the inner stile edge is straight up to the corner');
  approx(Math.max(...inRound.map(p => p.y)), 191, 1e-6, 'top rail 9 cm');
});

test('flap load check · LIFT_FITTING_ENTRY declares a load rating and buildModel checks lift-up flap weight', () => {
  assert.ok(typeof LIFT_FITTING_ENTRY.rules.ratedLoadKg === 'number' && LIFT_FITTING_ENTRY.rules.ratedLoadKg > 0,
    'lift fitting declares ratedLoadKg');

  const baseFlap: EditorDesign = {
    ...createKitchenDesign('upper', 'lift'),
    w: 80, h: 45, d: 35,
  };
  const model = buildModel({ pieces: [{ id: 1, name: 'Wall flap', x: 0, y: 142, z: 0, angle: 0, design: baseFlap }] });
  const flapCheck = model.pieces[0]!.loads.find(l => l.kind === 'flap-load');
  assert.ok(flapCheck, 'buildModel emits a flap-load check for lift-up wall cabinets');
  assert.ok(flapCheck.measured > 0 && flapCheck.limit === LIFT_FITTING_ENTRY.rules.ratedLoadKg);
  assert.ok(flapCheck.utilisation < 1, 'normal 80 × 45 cm flap stays within load rating');

  // Extreme heavy 150 × 60 cm × 35 mm lacquered MDF flap exceeds standard stay-lift capacity (18 kg).
  const heavyFlap: EditorDesign = {
    ...baseFlap,
    w: 150, h: 60, frontThickness: 3.5,
    secs: [[{ k: 'flap', h: 60 }]],
    materials: { ...defaultMaterials('White'), frontDecorId: 'egger-w1100-pm' },
  };
  const heavyModel = buildModel({ pieces: [{ id: 1, name: 'Heavy flap', x: 0, y: 142, z: 0, angle: 0, design: heavyFlap }] });
  const heavyCheck = heavyModel.pieces[0]!.loads.find(l => l.kind === 'flap-load');
  assert.ok(heavyCheck && heavyCheck.utilisation > 1,
    `oversized heavy flap (${heavyCheck?.measured.toFixed(1)} kg > ${heavyCheck?.limit} kg) flags overload`);
});
