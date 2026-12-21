import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { cabinetOpenings, doorFit, doorSpaces } from '../../src/domain/wardrobe/door-layout';
import { FITTINGS, ownsFront } from '../../src/domain/wardrobe/fittings';
import { kitchenItemFrontRects } from '../../src/domain/kitchen/owned-fronts';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { isKitchen } from '../../src/domain/furniture/furniture-module';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

const ws = (d: EditorDesign) => createWardrobeGeometry(() => ({ ...d, sel: 0, item: -1, divider: -1, space: null }), PLATFORM_KNOWN).widths() as number[];

test('no wardrobe fitting owns a front', () => {
  for (const f of FITTINGS) if (!('kitchen' in f)) assert.equal(ownsFront(f.key), false, f.key);
});

test("every wardrobe's and storage piece's door spaces are its door openings", () => {
  let n = 0;
  for (const [name, design] of constructionCases) {
    if (isKitchen(design)) continue;
    for (const doors of ['none', 'hinged'] as const) {
      const d = { ...design, doors }, widths = ws(d);
      assert.deepEqual(doorSpaces(d, widths, PLATFORM_KNOWN), cabinetOpenings(d, widths, PLATFORM_KNOWN), name);
      n++;
    }
  }
  assert.ok(n > 20, `${n} cases`);
});

test("a kitchen unit's door spaces leave out the fronts its fittings show", () => {
  const drawers = createKitchenDesign('base', PLATFORM_KNOWN, 'drawers');
  assert.deepEqual(doorSpaces(drawers, ws(drawers), PLATFORM_KNOWN), [], 'drawers close the whole unit');
  const empty = createKitchenDesign('base', PLATFORM_KNOWN, 'base');
  assert.deepEqual(doorSpaces(empty, ws(empty), PLATFORM_KNOWN), cabinetOpenings(empty, ws(empty), PLATFORM_KNOWN), 'nothing owns a front in an empty unit');
  const tower = { ...empty, secs: [[{ k: 'drawer' as const, h: 15, purpose: 'utensils' as const }], ...empty.secs.slice(1)] }, spaces = doorSpaces(tower, ws(tower), PLATFORM_KNOWN);
  assert.equal(spaces.length, 1, 'one space over the drawer');
  assert.deepEqual(spaces.map(s => s.row), [0]);
  // Each space stands half a reveal off the owned fronts round it, as a seam between two fronts does.
  const half = doorFit(tower, PLATFORM_KNOWN).reveal / 2, owned = kitchenItemFrontRects(tower, PLATFORM_KNOWN).filter(r => ownsFront(tower.secs[r.bay]![r.index]!.k));
  for (const s of spaces) {
    assert.ok(owned.some(r => Math.abs(r.y1 + half - s.y0) < 1e-6), `space at ${s.y0} sits on an owned front`);
    for (const r of owned) assert.ok(r.y1 <= s.y0 + 1e-6 || r.y0 >= s.y1 - 1e-6, 'no owned front within a space');
  }
});

test("a tap on a kitchen fitting's own front says why no door goes there", async () => {
  const { ownedFrontProblem } = await import('../../src/domain/wardrobe/door-shaping');
  const drawers = createKitchenDesign('base', PLATFORM_KNOWN, 'drawers');
  assert.equal(ownedFrontProblem(drawers, 30, 30, PLATFORM_KNOWN), 'Drawers alone take no door: their own fronts close the space.');
  const oven = createKitchenDesign('base', PLATFORM_KNOWN, 'oven-under');
  assert.equal(ownedFrontProblem(oven, 30, 50, PLATFORM_KNOWN), 'Built-in oven shows its own front: no door goes over it.');
  const plain = createKitchenDesign('base', PLATFORM_KNOWN);
  assert.equal(ownedFrontProblem(plain, 30, 50, PLATFORM_KNOWN), undefined, 'Shelves own no front: the door goes there');
  assert.equal(ownedFrontProblem({ ...plain, product: undefined } as never, 30, 50, PLATFORM_KNOWN), undefined, 'a wardrobe: never');
});
