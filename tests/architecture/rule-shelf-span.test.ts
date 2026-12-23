import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { RULES } from '../../src/checks/domain/drawings/manufacturing-rules/index';
import { shelfSpan } from '../../src/checks/domain/drawings/manufacturing-rules/shelf-span';
import { SHELF_SPAN, shelfSpanFor } from '../../src/furniture/domain/wardrobe/carcass';
import { assemblyGate, findingRule } from '../../src/checks/domain/assembly-gate';
import { inspect } from '../../src/checks/domain/inspect';
import { selectionContext } from '../../src/planner/domain/selection-config';
import { PANEL } from '../fixtures/platform-carcass';
import type { EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { alone, goldenWardrobes, wardrobe, welcomeSpaces } from './rule-fixtures';

/** A shelf spans at most 800 mm between supports in 18 mm board, 1000 mm in 25 mm board (D2), or it bows. */

const spans = (input: Parameters<typeof validateForManufacture>[1]) => validateForManufacture(PLATFORM_STUDIO, input).findings.filter(f => f.id.startsWith('shelf-span:'));
const shelves = (n: number) => Array.from({ length: n }, () => ({ k: 'shelf', h: 30 }) as EditorItem);
const bay = (w: number, items: EditorItem[], over = {}) => wardrobe({ w, n: 1, secs: [items, [], [], [], [], []], ...over });

test('one 124 cm bay of three shelves is refused, shelf by shelf, with the fix', () => {
  const found = spans(alone(bay(124, shelves(3))));
  assert.equal(found.length, 3, JSON.stringify(found));
  for (const f of found) {
    assert.equal(f.severity, 'critical');
    assert.equal(f.measured, 1204, 'the clear width between the sides: 1240 − 2 × 18 mm');
    assert.equal(f.limit, 800);
    assert.equal(f.fix, 'Add a partition');
    assert.equal(f.at?.mark, 'W1');
  }
});

test('an 80 cm bay passes; a 100 cm bay is within a 25 mm board, which is the fix', () => {
  assert.deepEqual(spans(alone(bay(80, shelves(3)))), []);
  const found = spans(alone(bay(100, shelves(1))));
  assert.deepEqual(found.map(f => [f.measured, f.fix]), [[964, 'Use 25 mm board']]);
});

test('a 973 mm shelf clears the span blocker starting at 25 mm, including custom stock above that', () => {
  // A 24 mm board spans nearly what a 25 mm one does (971 mm), not what an 18 mm one does; past 25 mm the span grows on.
  for (const [thickness, limit] of [[18, 800], [24, 971], [25, 1000], [28, 1120]] as const) {
    const input = alone(bay(100.9, shelves(6), { construction: { joints: 'confirmat', back: 'nailed', shelfThicknessMm: thickness } }));
    const inspected = inspect(PLATFORM_STUDIO, input, { profiles: [] }), piece = inspected.model.pieces[0]!;
    const found = assemblyGate(inspected.evaluation, piece.piece.id).blockers.filter(f => findingRule(f) === 'manufacturing:shelf-span');
    assert.deepEqual(found.map(f => [f.measured?.value, f.limit?.value]), limit < 973 ? Array.from({ length: 6 }, () => [973, limit]) : []);
    assert.equal(piece.make.parts.filter(p => p.name === 'Shelf').flatMap(p => p.boards).length, 6);
    for (const part of piece.make.parts.filter(p => p.name === 'Shelf')) assert.equal(Math.round(part.cut.thickness * 10), thickness);
    for (const part of piece.make.parts.filter(p => p.name === 'Side')) assert.equal(Math.round(part.cut.thickness * 10), 18);
  }
});

test('a divider standing under a long shelf supports it', () => {
  const items = [{ k: 'shelf', h: 30 } as EditorItem];
  const supported = bay(124, items, { dividers: [{ i: 0, orientation: 'vertical', x: 60, y0: 0, y1: 30 }] });
  assert.deepEqual(spans(alone(supported)).filter(f => f.measured! > 800), [], JSON.stringify(spans(alone(supported))));
});

test('the limits come from carcass.ts, and the planner reads the same 800 mm', () => {
  assert.deepEqual(SHELF_SPAN, { 18: 80, 25: 100 });
  assert.equal(shelfSpanFor(PANEL), 80);
  assert.equal(shelfSpanFor(2.5), 100);
  // Between the listed boards the span follows the thickness; outside them it grows and shrinks with it.
  assert.equal(shelfSpanFor(2.2), 91.4);
  assert.ok(shelfSpanFor(2.4) < 100 && shelfSpanFor(2.4) > shelfSpanFor(2.2));
  assert.equal(shelfSpanFor(4), 160);
  assert.equal(shelfSpanFor(1.6), 71.1);
  assert.equal(selectionContext({}).shelfSpan, 800);
  assert.ok(RULES.includes(shelfSpan));
});

test('no golden wardrobe and no welcome space is refused by the rule', () => {
  for (const [name, design] of goldenWardrobes()) assert.deepEqual(spans(alone(design)), [], name);
  for (const [name, input] of welcomeSpaces()) assert.deepEqual(spans(input), [], name);
});
