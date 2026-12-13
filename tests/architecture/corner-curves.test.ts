import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CORNER_CURVES, cornerCurve, cornerInnerBend, cornerLength, cornerLine, isCornerCurve, leastCornerLeg,
} from '../../src/domain/wardrobe/shape/corners';

/** Layer 1 of rounded corners (docs/handoffs/rounded-corners.md, D1): every curve of the registry, its ends square to the
 * boards it joins, its tightest radius and its length, measured from its own points rather than from its formula. */

const close = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (±${tol})`);
/** The radius of the circle through three points of a line. */
const radius3 = (a: { u: number; v: number }, b: { u: number; v: number }, c: { u: number; v: number }) => {
  const ab = Math.hypot(b.u - a.u, b.v - a.v), bc = Math.hypot(c.u - b.u, c.v - b.v), ca = Math.hypot(a.u - c.u, a.v - c.v);
  const area2 = Math.abs((b.u - a.u) * (c.v - a.v) - (c.u - a.u) * (b.v - a.v));
  return ab * bc * ca / (2 * area2);
};

test('the registry: one entry per curve, the parabola first, every key known', () => {
  assert.deepEqual(CORNER_CURVES.map(c => c.key), ['parabola', 'arc']);
  assert.deepEqual(CORNER_CURVES.map(c => c.label), ['Parabola', 'Round']);
  for (const curve of CORNER_CURVES) {
    assert.ok(isCornerCurve(curve.key));
    assert.equal(cornerCurve(curve.key), curve);
    assert.ok(curve.help.endsWith('.'));
  }
  assert.equal(isCornerCurve('ellipse'), false);
  assert.equal(cornerCurve('ellipse').key, 'parabola', 'a key since removed reads as the first curve');
});

test('every curve leaves both boards square: its ends on the legs, its normal along the board it meets', () => {
  for (const curve of CORNER_CURVES) for (const r of [3.6, 8, 25]) {
    const start = curve.at(r, 0), end = curve.at(r, 1);
    close(start.u, 0); close(start.v, r); close(end.u, r); close(end.v, 0);
    // At the side the normal points across the piece (u), at the top straight down (v).
    close(start.nu, 1); close(start.nv, 0); close(end.nu, 0); close(end.nv, 1);
    for (let k = 0; k <= 20; k++) {
      const p = curve.at(r, k / 20);
      close(Math.hypot(p.nu, p.nv), 1);
      assert.ok(p.u >= -1e-9 && p.u <= r + 1e-9 && p.v >= -1e-9 && p.v <= r + 1e-9, `${curve.key} stays inside its square`);
    }
  }
});

test('the handoff\'s hand check: a leg of 8 cm in an 18 mm board', () => {
  for (const key of ['parabola', 'arc']) {
    const corner = { r: 8, curve: key }, outer = cornerLine(corner), inner = cornerLine(corner, 1.8);
    close(outer[0]!.u, 0); close(outer[0]!.v, 8); close(outer.at(-1)!.u, 8); close(outer.at(-1)!.v, 0);
    close(inner[0]!.u, 1.8); close(inner[0]!.v, 8); close(inner.at(-1)!.u, 8); close(inner.at(-1)!.v, 1.8);
  }
  // The arc's middle line, half a board in: (π/2)(8 − 0.9).
  close(cornerLength({ r: 8, curve: 'arc' }, .9), Math.PI / 2 * 7.1, 1e-3);
  close(cornerLength({ r: 8, curve: 'arc' }, .9), 11.153, 1e-3);
  assert.equal(leastCornerLeg('arc', 1.8), 3.6);
  assert.equal(leastCornerLeg('parabola', 1.8), 5.1);
});

test('the tightest radius each entry states is the one its line turns at, and legFor undoes it', () => {
  for (const curve of CORNER_CURVES) {
    const r = 10, steps = 2000, line = Array.from({ length: steps + 1 }, (_, k) => curve.at(r, k / steps));
    let tightest = Infinity;
    for (let k = 1; k < steps; k++) tightest = Math.min(tightest, radius3(line[k - 1]!, line[k]!, line[k + 1]!));
    close(tightest, curve.tightest(r), 1e-3);
    close(curve.legFor(curve.tightest(r)), r);
  }
  // The parabola turns tightest in the middle: r / √2.
  close(cornerCurve('parabola').tightest(10), 10 / Math.SQRT2);
});

test('the inner face is the outer line moved a board in, and bends tighter by that board', () => {
  for (const curve of CORNER_CURVES) {
    const corner = { r: 12, curve: curve.key }, t = 1.8, outer = cornerLine(corner, 0, 200), inner = cornerLine(corner, t, 200);
    outer.forEach((p, k) => close(Math.hypot(inner[k]!.u - p.u, inner[k]!.v - p.v), t));
    close(cornerInnerBend(corner, t), curve.tightest(12) - t);
    // At the least leg the inner face bends no tighter than the board is thick.
    const least = { r: leastCornerLeg(curve.key, t), curve: curve.key };
    assert.ok(cornerInnerBend(least, t) >= t - 1e-9);
    assert.ok(cornerInnerBend({ ...least, r: least.r - .1 }, t) < t);
  }
});

test('a corner\'s cut length: the arc\'s exactly, the parabola\'s longer than the arc\'s and shorter than the two legs', () => {
  for (const r of [5, 8, 20]) {
    close(cornerLength({ r, curve: 'arc' }), Math.PI / 2 * r, 1e-3);
    const parabola = cornerLength({ r, curve: 'parabola' });
    // A quadratic Bézier with equal legs: r (1 + ln(1 + √2) / √2).
    close(parabola, r * (1 + Math.log(1 + Math.SQRT2) / Math.SQRT2), 1e-3);
    assert.ok(parabola > Math.PI / 2 * r && parabola < 2 * r);
  }
});
