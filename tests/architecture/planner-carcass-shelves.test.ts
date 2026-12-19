import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { blank19, firstProposal, liveIssues, verify } from './planner-carcass-cases';

/** B17 (planner-carcass.test.ts), the widths walked on shelves of their own thickness: a file of its own, they take the longest. */

test('shelves of their own thickness (16, 25 and 30 mm) on a 19 mm carcass: 60 to 300 cm pass the live check and verifyPiece', () => {
  for (const shelfMm of [16, 25, 30]) for (let w = 60; w <= 300; w += 20) {
    const made = firstProposal(() => blank19(w, 230, 60, 12, undefined, shelfMm));
    assert.ok(made, `${shelfMm} mm shelves, ${w} × 230 × 60: Auto design proposes something`);
    const { design } = made!;
    assert.deepEqual(liveIssues(design), [], `${shelfMm} mm shelves, ${w} × 230 × 60: live check`);
    assert.deepEqual(verify(design), [], `${shelfMm} mm shelves, ${w} × 230 × 60: verifyPiece`);
  }
});
