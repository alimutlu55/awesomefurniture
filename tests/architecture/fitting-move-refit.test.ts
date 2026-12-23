import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';

test('dragging a full-width hanging rail beside an L-corner refits it to the clear open column instead of staying stuck', () => {
  const design = {
    ...createInitialDesign(),
    w: 200, h: 240, d: 60, n: 1, wt: [100], doors: 'none' as const,
    dividers: [
      { i: 0, orientation: 'vertical' as const, x: 82.9, y0: 0, y1: 69.8 },
      { i: 0, orientation: 'horizontal' as const, x0: 0, x1: 82, y: 68.9 },
    ],
    secs: [[
      { k: 'drawer' as const, h: 22.6, x: 0, w: 82, y: 0 },
      { k: 'drawer' as const, h: 22.6, x: 0, w: 82, y: 22.6 },
      { k: 'drawer' as const, h: 22.8, x: 0, w: 82, y: 45.2 },
      { k: 'long' as const, h: 158.6, x: 0, w: 196.4, y: 69.8 },
    ]],
  };
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...design, sel: 0, item: 3, divider: -1, space: null }));
  // Drag the 196.4 cm hanging rail down-right into the 112.6 × 228.4 open right column (pointer around x=140, y=80).
  const plan = geometry.planFreeMove({ i: 0, j: 3 }, 0, { x: 140 - 196.4 / 2, y: 80 - 158.6 / 2 }, { free: true }) as { valid: boolean; unchanged?: boolean; reason?: string; layouts?: Record<number, { x0: number; x1: number; relY0: number }[]>; index?: number };
  assert.equal(plan.valid, true, plan.reason);
  assert.ok(!plan.unchanged, 'rail actually moved instead of snapping back to its old position');
  const placed = plan.layouts![0]![plan.index!]!;
  assert.ok(placed.x0 >= 83.7 && placed.x1 <= 196.5, `placed inside right column: ${placed.x0}..${placed.x1}`);
  assert.ok(placed.relY0 < 50, `moved down into right column: y=${placed.relY0}`);
});

test('dragging a hanging rail into a narrower bay refits its width when above minWidth and refuses when narrower than minWidth', () => {
  const twoBays = {
    ...createInitialDesign(),
    w: 180, h: 220, d: 60, n: 2, wt: [100, 75], doors: 'none' as const, dividers: [],
    secs: [[{ k: 'long' as const, h: 160, y: 0 }], []],
  };
  const g1 = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...twoBays, sel: 0, item: 0, divider: -1, space: null }));
  const moved = g1.planFreeMove({ i: 0, j: 0 }, 1, { x: 0, y: 0 }, { free: true });
  assert.equal(moved.valid, true, moved.reason);
  const narrowBay = { ...twoBays, w: 140, wt: [100, 30] };
  const g2 = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...narrowBay, sel: 0, item: 0, divider: -1, space: null }));
  const refused = g2.planFreeMove({ i: 0, j: 0 }, 1, { x: 0, y: 0 }, { free: true });
  assert.equal(refused.valid, false, 'bay narrower than 45 cm minWidth is still refused');
});
