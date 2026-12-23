// Where a turnable piece's turn handle goes (furniture/domain/pieces/turn-handle.ts): on its ring at the front left, at the level
// the piece itself is at, and never far from it, whatever its size or whether it stands or hangs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TURN_REACH, turnButtonAt, turnHandleIn, turnRingRadius } from '../../src/furniture/domain/pieces/turn-handle';
import { pieceAxes } from '../../src/kit/domain/pieces/piece-motion';

const sizes = [30, 45, 60, 80, 100, 120, 180, 240, 300, 360].flatMap(width => [20, 35, 45, 58, 65, 80, 100, 200].map(depth => ({ width, depth })));

test('the button rides the ring at the front left of the piece', () => {
  for (const { width, depth } of sizes) {
    const at = turnButtonAt(width, depth), label = `${width} × ${depth}`;
    assert.ok(Math.abs(Math.hypot(at.x, at.z) - turnRingRadius(width, depth)) < 1e-6, label + ': on the ring');
    assert.ok(at.x < 0, label + ': left of the middle');
    assert.ok(at.z > depth / 2, label + ': in front of the piece');
  }
});
test('it is never further in front of the piece than a hand reaches, however wide the piece', () => {
  for (const { width, depth } of sizes) {
    const gap = turnButtonAt(width, depth).z - depth / 2;
    assert.ok(gap <= TURN_REACH + 1e-6, `${width} × ${depth}: ${gap.toFixed(1)} cm in front`);
  }
  // A small piece keeps the place it always had.
  const small = turnButtonAt(60, 35), radius = turnRingRadius(60, 35);
  assert.ok(Math.abs(small.x + radius * .55) < .05 && Math.abs(small.z - radius * .835) < .05);
});
test('in the room it is at the piece\'s own level: under a unit that hangs, on the floor by one that stands', () => {
  const standing = { x: 100, y: 0, z: 50, angle: 0, width: 240, depth: 60, height: 236 };
  const hung = { x: 183, y: 142, z: 90, angle: 270, width: 60, depth: 35, height: 70 };
  for (const body of [standing, hung]) {
    const at = turnHandleIn(body), local = turnButtonAt(body.width, body.depth), { u, f } = pieceAxes(body.angle);
    assert.ok(at.y >= body.y && at.y - body.y < 2, `${at.y} is at the underside (${body.y})`);
    assert.ok(Math.abs(at.x - (body.x + u.x * local.x + f.x * local.z)) < 1e-6 && Math.abs(at.z - (body.z + u.z * local.x + f.z * local.z)) < 1e-6);
    // Never further from the piece's nearest edge than the reach and the ring's margin allow.
    assert.ok(Math.hypot(at.x - body.x, at.z - body.z) <= turnRingRadius(body.width, body.depth) + 1e-6);
  }
});
