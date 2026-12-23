import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes, wardrobe, welcomeSpaces } from './rule-fixtures';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { fitting } from '../../src/design/domain/wardrobe/fittings';

/** A slot between two boards (manufacturing-rules/board-slot.ts): two fittings left a little apart get a board each,
 * with a gap between that nothing goes in. The check warns; closing the gap makes them one board. */

const slots = (input: DrawingInput) => validateForManufacture(PLATFORM_STUDIO, input).findings.filter(f => f.id.startsWith('board-slot:'));
const bay = (items: EditorDesign['secs'][number]) => wardrobe({ w: 104, h: 220, d: 60, n: 1, wt: [1], secs: [items], doors: 'none', dividers: [] });

test('two fittings a little apart leave a slot between two boards: a warning with the gap and the fix', () => {
  const found = slots(alone(bay([{ k: 'drawer', h: 22, y: 0, purpose: 'folded' }, { k: 'shelf', h: 30, y: 25, purpose: 'accessories' }])));
  assert.equal(found.length, 1);
  const f = found[0]!;
  assert.equal(f.severity, 'warning', 'it can be built: a warning, not a blocker');
  assert.deepEqual([f.measured, f.limit], [30, fitting('void')!.min * 10], 'the gap, and the least a space is good for, in mm');
  assert.match(f.message, /two boards 30 mm apart/);
  assert.match(f.fix!, /Close the gap/);
});

test('fittings that touch, or stand a usable space apart, leave no slot', () => {
  assert.deepEqual(slots(alone(bay([{ k: 'drawer', h: 22, y: 0, purpose: 'folded' }, { k: 'shelf', h: 30, y: 22, purpose: 'accessories' }]))), []);
  assert.deepEqual(slots(alone(bay([{ k: 'drawer', h: 22, y: 0, purpose: 'folded' }, { k: 'shelf', h: 30, y: 40, purpose: 'accessories' }]))), []);
  // Drawers up to 5 cm apart are one stack: no board between them, so no slot.
  assert.deepEqual(slots(alone(bay([{ k: 'drawer', h: 22, y: 0, purpose: 'folded' }, { k: 'drawer', h: 22, y: 25, purpose: 'folded' }]))), []);
  // A rail over a shelf has no board under it: the gap is clear room.
  assert.deepEqual(slots(alone(bay([{ k: 'shelf', h: 30, y: 0, purpose: 'accessories' }, { k: 'short', h: 100, y: 33, purpose: 'short' }]))), []);
});

test('nothing the app builds itself has a slot: each kind of unit and preset, the golden and welcome designs', () => {
  for (const [name, design] of constructionCases) assert.deepEqual(slots(alone(design)), [], name);
  for (const [name, design] of goldenWardrobes()) assert.deepEqual(slots(alone(design)), [], name);
  for (const [name, input] of welcomeSpaces()) assert.deepEqual(slots(input), [], name);
});
