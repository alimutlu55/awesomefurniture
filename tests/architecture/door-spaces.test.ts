import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { cabinetOpenings, doorSpaces } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorFit } from '../../src/furniture/domain/wardrobe/door-fit';
import { FITTINGS, ownsFront } from '../../src/design/domain/wardrobe/fittings';
import { kitchenItemFrontRects } from '../../src/furniture/domain/kitchen/owned-fronts';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { isKitchen } from '../../src/design/domain/furniture/furniture-traits';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

const ws = (d: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...d, sel: 0, item: -1, divider: -1, space: null })).widths() as number[];

test('no wardrobe fitting owns a front', () => {
  for (const f of FITTINGS) if (!('kitchen' in f)) assert.equal(ownsFront(f.key), false, f.key);
});

test("every wardrobe's and storage piece's door spaces are its door openings", () => {
  let n = 0;
  for (const [name, design] of constructionCases) {
    if (isKitchen(design)) continue;
    for (const doors of ['none', 'hinged'] as const) {
      const d = { ...design, doors }, widths = ws(d);
      assert.deepEqual(doorSpaces(PLATFORM_STUDIO, d, widths), cabinetOpenings(PLATFORM_STUDIO, d, widths), name);
      n++;
    }
  }
  assert.ok(n > 20, `${n} cases`);
});

test("a kitchen unit's door spaces leave out the fronts its fittings show", () => {
  const drawers = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers');
  assert.deepEqual(doorSpaces(PLATFORM_STUDIO, drawers, ws(drawers)), [], 'drawers close the whole unit');
  const empty = createKitchenDesign(PLATFORM_STUDIO, 'base', 'base');
  assert.deepEqual(doorSpaces(PLATFORM_STUDIO, empty, ws(empty)), cabinetOpenings(PLATFORM_STUDIO, empty, ws(empty)), 'nothing owns a front in an empty unit');
  const tower = { ...empty, secs: [[{ k: 'drawer' as const, h: 15, purpose: 'utensils' as const }], ...empty.secs.slice(1)] }, spaces = doorSpaces(PLATFORM_STUDIO, tower, ws(tower));
  assert.equal(spaces.length, 1, 'one space over the drawer');
  assert.deepEqual(spaces.map(s => s.row), [0]);
  // Each space stands half a reveal off the owned fronts round it, as a seam between two fronts does.
  const half = doorFit(PLATFORM_STUDIO, tower).reveal / 2, owned = kitchenItemFrontRects(PLATFORM_STUDIO, tower).filter(r => ownsFront(tower.secs[r.bay]![r.index]!.k));
  for (const s of spaces) {
    assert.ok(owned.some(r => Math.abs(r.y1 + half - s.y0) < 1e-6), `space at ${s.y0} sits on an owned front`);
    for (const r of owned) assert.ok(r.y1 <= s.y0 + 1e-6 || r.y0 >= s.y1 - 1e-6, 'no owned front within a space');
  }
});

test("a tap on a kitchen fitting's own front says why no door goes there", async () => {
  const { ownedFrontProblem } = await import('../../src/furniture/domain/wardrobe/door-shaping');
  const drawers = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers');
  assert.equal(ownedFrontProblem(PLATFORM_STUDIO, drawers, 30, 30), 'Drawers alone take no door: their own fronts close the space.');
  const oven = createKitchenDesign(PLATFORM_STUDIO, 'base', 'oven-under');
  assert.equal(ownedFrontProblem(PLATFORM_STUDIO, oven, 30, 50), 'Built-in oven shows its own front: no door goes over it.');
  const plain = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.equal(ownedFrontProblem(PLATFORM_STUDIO, plain, 30, 50), undefined, 'Shelves own no front: the door goes there');
  assert.equal(ownedFrontProblem(PLATFORM_STUDIO, { ...plain, product: undefined } as never, 30, 50), undefined, 'a wardrobe: never');
});
