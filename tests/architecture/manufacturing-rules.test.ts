import type { DrawingPiece } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { RULES, type Rule } from '../../src/checks/domain/drawings/manufacturing-rules/index';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';

/** Engineering rules: each one reports the limit, what the design measures and the change that clears it. */

const wardrobe = (id: number, x: number, design = createInitialDesign()): DrawingPiece => ({ id, name: 'Wardrobe ' + id, x, y: 0, z: 5 + design.d / 2, angle: 0, design });

test('a rule added to the list reports its limit, measured value, fix and part through the manufacturing check', () => {
  const stub: Rule = (_studioCtx, _input, pieces) => pieces.map(p => ({ id: 'stub:' + p.mark, severity: 'critical', area: 'assembly', marks: [p.mark],
    message: p.mark + ' is too wide', rule: 'Stub limit', limit: 600, measured: 1180, fix: 'Split into 2 leaves of 590 mm', at: { mark: p.mark, board: 3 } }));
  const input = { pieces: [wardrobe(1, 0)] };
  const v = validateForManufacture(PLATFORM_STUDIO, input, [], [...RULES, stub]);
  const found = v.findings.find(f => f.id === 'stub:W1');
  assert.ok(found, JSON.stringify(v.findings));
  assert.equal(found.limit, 600);
  assert.equal(found.measured, 1180);
  assert.equal(found.fix, 'Split into 2 leaves of 590 mm');
  assert.deepEqual(found.at, { mark: 'W1', board: 3 });
  assert.equal(v.ready, false, 'a critical rule finding blocks the export');
});

test('rules run after the existing checks, which keep their ids and order', () => {
  const input = { pieces: [wardrobe(1, 0), wardrobe(2, 50)] };
  const before = validateForManufacture(PLATFORM_STUDIO, input, [], []).findings;
  const stub: Rule = () => [{ id: 'stub', severity: 'warning', area: 'assembly', marks: [], message: 'last', rule: 'Stub' }];
  const after = validateForManufacture(PLATFORM_STUDIO, input, [], [stub]).findings;
  assert.deepEqual(after.slice(0, before.length), before);
  assert.equal(after.at(-1)!.id, 'stub');
  assert.ok(before.length > 0, 'the overlapping pieces give existing findings to compare');
});

test('the default list is what validateForManufacture runs', () => {
  const input = { pieces: [wardrobe(1, 0)] };
  assert.deepEqual(validateForManufacture(PLATFORM_STUDIO, input).findings, validateForManufacture(PLATFORM_STUDIO, input, [], RULES).findings);
});
