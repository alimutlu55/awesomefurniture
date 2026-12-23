import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorTop } from '../../src/furniture/domain/wardrobe/door-leaf';
import { doorFit, leafThickness } from '../../src/furniture/domain/wardrobe/door-fit';
import { doorHandleHeight, frontRevealOf, handleHeightOf, HANDLE_REACH_CM } from '../../src/furniture/domain/wardrobe/front-values';
import { kitchenFrontThickness } from '../../src/furniture/domain/kitchen/installation-parts';
import { kitchenItemFrontRect } from '../../src/furniture/domain/kitchen/owned-fronts';
import { handleKind, handlePlacement, resolveLeafHandle } from '../../src/catalogue/domain/wardrobe/handles';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

const ws = (d: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...d, sel: 0, item: -1, divider: -1, space: null })).widths() as number[];
const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} against ${b}`);

test("a wardrobe's doors take the piece's handle height", () => {
  const design = createInitialDesign();
  assert.equal(doorHandleHeight(design), handleHeightOf(design));
});

test("a kitchen door's handle is at the edge nearest a hand's reach", () => {
  const handle = resolveLeafHandle(PLATFORM_STUDIO, resolveMaterials(createKitchenDesign(PLATFORM_STUDIO, 'upper')), undefined);
  for (const [unit, edge] of [['upper', 'bottom'], ['base', 'top']] as const) {
    const design = { ...createKitchenDesign(PLATFORM_STUDIO, unit, unit), doors: 'hinged' as const }, [leaf] = cabinetDoorLeaves(PLATFORM_STUDIO, design, ws(design));
    const top = Math.max(...doorTop(PLATFORM_STUDIO, design, leaf!.x0, leaf!.x1).map(p => p.y));
    const at = handlePlacement({ ...leaf!, y1: top, door: true }, handle, doorHandleHeight(design));
    assert.ok(edge === 'bottom' ? at.y - leaf!.y0 < 10 : top - at.y < 10, `${unit}: handle at ${at.y} on ${leaf!.y0}..${top}`);
  }
  // A tall unit's door spanning a hand's reach takes its handle there.
  const tall = { ...createKitchenDesign(PLATFORM_STUDIO, 'tall', 'tall'), doors: 'hinged' as const };
  assert.equal(doorHandleHeight(tall), HANDLE_REACH_CM);
});

test("a plain 60 × 72 base unit's door is the front a fitting filling the unit would have", () => {
  const empty = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'base'), doors: 'hinged' as const }, [leaf, more] = cabinetDoorLeaves(PLATFORM_STUDIO, empty, ws(empty));
  assert.ok(leaf && !more, 'one leaf');
  // A fitting with a front of its own (a drawer) over the whole inside: where its front stands is where the door stands.
  const h = kitchenInside(empty.h, 'base'), filled = { ...createKitchenDesign(PLATFORM_STUDIO, 'base'), secs: [[{ k: 'drawer', h }]] } as EditorDesign;
  assert.equal(h, 74.4, 'the unit\'s whole inside');
  const stock = wardrobePanelThickness(PLATFORM_STUDIO, filled), pos = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...filled, sel: 0, item: -1, divider: -1, space: null })).computeLayout(0)[0]!;
  const r = kitchenItemFrontRect(PLATFORM_STUDIO, filled, stock, pos, h), gap = frontRevealOf(filled) / 2;
  close(leaf.x0, r.x0 + gap, 'left'); close(leaf.x1, r.x1 - gap, 'right'); close(leaf.y0, r.y0 + gap, 'bottom');
  close(Math.max(...doorTop(PLATFORM_STUDIO, empty, leaf.x0, leaf.x1).map(p => p.y)), r.y1 - gap, 'top');
  // It stands on the carcass edge as a kitchen front is cut: its middle half its thickness in front.
  const t = leafThickness(PLATFORM_STUDIO, empty, leaf);
  close(t, kitchenFrontThickness(PLATFORM_STUDIO, filled), 'thickness');
  close(doorFit(PLATFORM_STUDIO, empty).standoff, t / 2, 'standoff');
});

test('both fixings of a 160 mm pull stay inside upper and lower doors', () => {
  const handle = { kind: handleKind(PLATFORM_STUDIO, 'bar'), size: 160 as const };
  for (const y0 of [0, 194]) {
    const y1 = y0 + 48;
    const at = handlePlacement({ x0: 0, x1: 48, y0, y1, door: true, hinge: 'left' }, handle, 100);
    assert.equal(at.screws.length, 2);
    for (const [, y] of at.screws) assert.ok(y >= y0 + 1 && y <= y1 - 1);
  }
});
