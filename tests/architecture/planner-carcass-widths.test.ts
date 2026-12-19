import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { blank19, ceilingMargins, firstProposal, liveIssues, verify } from './planner-carcass-cases';

/**
 * B17: both planners plan on the piece's own carcass (board thickness and interior floor), carried in the planner
 * configuration (planner-carcass.ts). No catalog is installed: the pieces carry saved construction values.
 */

test('19 mm board on a 12 cm plinth: Auto design plans 60, 180 and 300 cm, and each first proposal passes the live check and verifyPiece', () => {
  for (const w of [60, 180, 300]) {
    const made = firstProposal(() => blank19(w, 230, 60, 12));
    assert.ok(made, `${w} × 230 × 60: Auto design proposes something`);
    const { design } = made!;
    assert.deepEqual(liveIssues(design), [], `${w} × 230 × 60: live check`);
    assert.ok(ceilingMargins(design).every(m => m >= -.05), `${w} × 230 × 60: under the top board (${ceilingMargins(design).map(m => m.toFixed(2))})`);
    assert.deepEqual(verify(design), [], `${w} × 230 × 60: verifyPiece`);
  }
});
