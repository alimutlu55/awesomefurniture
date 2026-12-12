import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { cabinetDoorAreas, doorFit, doorSpaces } from '../../src/domain/wardrobe/door-layout';
import { FITTINGS, ownsFront } from '../../src/domain/wardrobe/fittings';
import { kitchenItemFrontRects } from '../../src/domain/kitchen/owned-fronts';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { isKitchen } from '../../src/domain/furniture/furniture-module';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

const ws = (d: EditorDesign) => createWardrobeGeometry(() => ({ ...d, sel: 0, item: -1, divider: -1, space: null })).widths() as number[];

test('no wardrobe fitting owns a front', () => {
  for (const f of FITTINGS) if (!('kitchen' in f)) assert.equal(ownsFront(f.key), false, f.key);
});

test("every wardrobe's and storage piece's door spaces are its door openings", () => {
  let n = 0;
  for (const [name, design] of constructionCases) {
    if (isKitchen(design)) continue;
    for (const doors of ['none', 'hinged'] as const) {
      const d = { ...design, doors }, widths = ws(d);
      assert.deepEqual(doorSpaces(d, widths), cabinetDoorAreas(d, widths), name);
      n++;
    }
  }
  assert.ok(n > 20, `${n} cases`);
});

test("a kitchen unit's door spaces leave out the fronts its fittings show", () => {
  const drawers = createKitchenDesign('base', 'drawers');
  assert.deepEqual(doorSpaces(drawers, ws(drawers)), [], 'drawers close the whole unit');
  const empty = createKitchenDesign('base', 'base');
  assert.deepEqual(doorSpaces(empty, ws(empty)), cabinetDoorAreas(empty, ws(empty)), 'nothing owns a front in an empty unit');
  const tower = { ...empty, secs: [[{ k: 'cutlery' as const, h: 15, purpose: 'utensils' as const }], ...empty.secs.slice(1)] }, spaces = doorSpaces(tower, ws(tower));
  assert.equal(spaces.length, 1, 'one space over the drawer');
  assert.deepEqual(spaces.map(s => s.row), [0]);
  // Each space stands half a reveal off the owned fronts round it, as a seam between two fronts does.
  const half = doorFit(tower).reveal / 2, owned = kitchenItemFrontRects(tower).filter(r => ownsFront(tower.secs[r.bay]![r.index]!.k));
  for (const s of spaces) {
    assert.ok(owned.some(r => Math.abs(r.y1 + half - s.y0) < 1e-6), `space at ${s.y0} sits on an owned front`);
    for (const r of owned) assert.ok(r.y1 <= s.y0 + 1e-6 || r.y0 >= s.y1 - 1e-6, 'no owned front within a space');
  }
});

test('an oven tower has exactly two door spaces, over its two Shelves', () => {
  const tower = createKitchenDesign('tall', 'oven-tower'), spaces = doorSpaces(tower, ws(tower));
  assert.equal(spaces.length, 2);
  const half = doorFit(tower).reveal / 2, rects = kitchenItemFrontRects(tower);
  const shelves = rects.filter(r => tower.secs[r.bay]![r.index]!.k === 'cupboard');
  assert.equal(shelves.length, 2);
  // Each space is the rectangle the cupboard's own front had, half a reveal in all round.
  spaces.forEach((s, n) => {
    const r = shelves[n]!;
    for (const [got, want] of [[s.x0, r.x0 + half], [s.x1, r.x1 - half], [s.y0, r.y0 + half]] as const) assert.ok(Math.abs(got - want) < 1e-6, `${got} against ${want}`);
    assert.ok(Number.isFinite(r.y1) && (s.y1 === Infinity || Math.abs(s.y1 - (r.y1 - half)) < 1e-6), `top ${s.y1} against ${r.y1 - half}`);
  });
});

test("a tap on a kitchen fitting's own front says why no door goes there", async () => {
  const { ownedFrontProblem } = await import('../../src/domain/wardrobe/door-shaping');
  const drawers = createKitchenDesign('base', 'drawers');
  assert.equal(ownedFrontProblem(drawers, 30, 30), 'Drawers alone take no door: their own fronts close the space.');
  const oven = createKitchenDesign('base', 'oven-under');
  assert.equal(ownedFrontProblem(oven, 30, 50), 'Built-in oven shows its own front: no door goes over it.');
  const plain = createKitchenDesign('base');
  assert.equal(ownedFrontProblem(plain, 30, 50), undefined, 'Shelves own no front: the door goes there');
  assert.equal(ownedFrontProblem({ ...plain, product: undefined } as never, 30, 50), undefined, 'a wardrobe: never');
});
