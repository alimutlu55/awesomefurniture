import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes, wardrobe, welcomeSpaces } from './rule-fixtures';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import type { DrawingInput } from '../../src/domain/drawings/room-pieces';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/domain/planner/wardrobe-composer';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { fitting } from '../../src/domain/wardrobe/fittings';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

/** A slot between two boards (manufacturing-rules/board-slot.ts): two fittings left a little apart get a board each,
 * with a gap between that nothing goes in. The check warns; closing the gap makes them one board. */

const slots = (input: DrawingInput) => validateForManufacture(input).findings.filter(f => f.id.startsWith('board-slot:'));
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

test('nothing the app builds itself has a slot: every unit and preset, the golden and welcome designs, Auto design', () => {
  for (const [name, design] of constructionCases) assert.deepEqual(slots(alone(design)), [], name);
  for (const [name, design] of goldenWardrobes()) assert.deepEqual(slots(alone(design)), [], name);
  for (const [name, input] of welcomeSpaces()) assert.deepEqual(slots(input), [], name);
  for (const w of [80, 120, 180, 240, 300]) {
    const blank = () => Object.assign(createEditorState(platform), { w, h: 236, d: 60, doors: 'none' as const });
    for (const p of generateDesignedLayouts(createWardrobeGeometry(() => blank()).plannerConfig()).slice(0, 2)) {
      const s = blank();
      createDesignCommands(() => s, {}, { fittings: undefined, items: platform, limits: platform.limits }).applyProposal(p as never);
      assert.deepEqual(slots(alone(s)), [], `Auto design ${w} cm`);
    }
  }
});
