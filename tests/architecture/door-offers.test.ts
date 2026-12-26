import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorOffers, leafCountProblem, putDoors } from '../../src/doors/domain/door-offers';
import { doorTop } from '../../src/furniture/domain/wardrobe/door-leaf';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';

/** What Fronts shows on a piece (door-offers.ts): the doors each opening would get, the openings doors do not fit and why,
 * and the doors a changed size has made too large. Nothing here changes a piece: only `putDoors` does, for what is tapped. */

const widths = (s: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => s).widths();
const piece = (over: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(PLATFORM_STUDIO), w: 160, h: 220, d: 60, n: 2, doors: 'none', secs: [[], [], [], [], [], []], dividers: [], ...over });
const offersOf = (s: EditorDesign) => doorOffers(PLATFORM_STUDIO, s, widths(s));
const hung = (s: EditorDesign) => cabinetDoors(PLATFORM_STUDIO, s, widths(s)).filter(d => d.of > 0).map(d => d.openings.map(o => leafKey(o.bay, o.row)).join('+') + ': ' + d.of);
function put(s: EditorDesign, keys?: readonly string[]): EditorDesign {
  const made = putDoors(PLATFORM_STUDIO, s, widths(s), keys);
  assert.ok(!('reason' in made), 'reason' in made ? made.reason : '');
  return { ...s, fronts: made.fronts, doors: made.doors };
}
/** Fixed shelves across bay `i` at these heights. */
const shelves = (s: EditorDesign, i: number, ys: readonly number[]) => ys.map(y => ({ i, orientation: 'horizontal' as const, x0: 0, x1: widths(s)[i]!, y }));

test('every opening of a piece without doors offers the doors it would get: one up to 60 cm, else a pair', () => {
  const s = piece({ w: 150, wt: [45, 100, 100, 100, 100, 100] }), { offers, misfits, faults } = offersOf(s);
  assert.deepEqual(offers.map(o => [o.key, o.leaves]), [['0.0', 1], ['1.0', 2]]);
  assert.deepEqual([misfits, faults], [[], []]);
});

test('a bay of shelves is one opening: one door over all of them, not one for each shelf', () => {
  const s = piece({ w: 110 });
  s.dividers = shelves(s, 0, [60, 110, 160]);
  const { offers } = offersOf(s);
  assert.deepEqual(offers.map(o => o.openings.length), [4, 1]);
  assert.deepEqual(hung(put(s, [offers[0]!.key])), ['0.0+0.1+0.2+0.3: 1']);
});

test('a tap puts on the doors of that opening alone, and the others go on offering theirs', () => {
  const s = piece(), one = put(s, ['1.0']);
  assert.deepEqual(hung(one), ['1.0: 2']);
  assert.deepEqual(offersOf(one).offers.map(o => o.key), ['0.0']);
});

test('putting doors on every opening keeps the doors there are as they were hung', () => {
  const s = piece({ w: 110 }), one = put(s, ['0.0']);
  one.fronts = { ...one.fronts, leaves: { ...one.fronts!.leaves, '0.0': { ...one.fronts!.leaves!['0.0'], hinge: 'right', style: 'shaker' } } };
  const all = put(one);
  assert.deepEqual(hung(all), ['0.0: 1', '1.0: 1']);
  assert.equal(all.fronts?.leaves?.['0.0']?.hinge, 'right');
  assert.equal(all.fronts?.leaves?.['0.0']?.style, 'shaker');
  assert.deepEqual(offersOf(all).offers, []);
});

test('an opening too wide for a pair offers no door: it says how wide it is, and sliding doors only where they would close the whole front', () => {
  const wide = offersOf(piece({ w: 200, n: 1 }));
  assert.deepEqual(wide.offers, []);
  assert.deepEqual(wide.misfits.map(m => [m.key, m.problem, Math.round(m.size), m.sliding]), [['0.0', 'wide', 200, true]]);
  const part = offersOf(piece({ w: 200, wt: [50, 140, 100, 100, 100, 100] }));
  assert.deepEqual(part.offers.map(o => o.key), ['0.0']);
  assert.deepEqual(part.misfits.map(m => [m.key, m.problem, m.sliding]), [['1.0', 'wide', false]]);
});

test('an opening too tall for a door says how tall it is, and a fixed shelf in it makes two that fit', () => {
  const s = piece({ w: 90, h: 270, n: 1 }), tall = offersOf(s);
  assert.deepEqual(tall.offers, []);
  assert.deepEqual(tall.misfits.map(m => [m.key, m.problem]), [['0.0', 'tall']]);
  assert.ok(tall.misfits[0]!.size > 240 && tall.misfits[0]!.size <= 270);
  s.dividers = shelves(s, 0, [200]);
  assert.deepEqual(offersOf(s).offers.map(o => o.leaves), [2, 2]);
  assert.deepEqual(offersOf(s).misfits, []);
});

test('a space drawers close with their own fronts offers nothing', () => {
  const s = piece({ w: 90, n: 1, secs: [[{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }], [], [], [], [], []] });
  s.dividers = shelves(s, 0, [44]);
  const { offers, misfits } = offersOf(s);
  assert.deepEqual(offers.map(o => o.key), ['0.1']);
  assert.deepEqual(misfits, []);
});

test('doors a wider piece has made too wide are marked, and stay as they are', () => {
  const s = put(piece({ w: 200 })), wider: EditorDesign = { ...s, w: 300 };
  const { faults, offers } = offersOf(wider);
  assert.deepEqual(faults.map(f => [f.key, f.problem, f.leaves, Math.round(f.size)]), [['0.0', 'wide', 2, 75], ['1.0', 'wide', 2, 75]]);
  assert.deepEqual(offers, []);
  assert.deepEqual(hung(wider), hung(s));
});

test('sliding doors close the whole front: no opening offers doors of its own', () => {
  const s = piece({ w: 200, doors: 'hinged', fronts: { sliding: {} } });
  assert.deepEqual(offersOf(s), { offers: [], misfits: [], faults: [] });
});

test('one door where it would be wider than 60 cm is refused with its width; a pair is not', () => {
  const s = put(piece({ w: 180 }));
  assert.equal(leafCountProblem(PLATFORM_STUDIO, s, widths(s), '0.0.0', 1), 'One door here would be 90 cm wide. 60 at most.');
  assert.equal(leafCountProblem(PLATFORM_STUDIO, s, widths(s), '0.0.0', 2), undefined);
  const narrow = put(piece({ w: 110 }));
  assert.equal(leafCountProblem(PLATFORM_STUDIO, narrow, widths(narrow), '0.0.0', 1), undefined);
});

test('one door over a wide kitchen cabinet is not called too wide: the row round a corner may cover part of it', () => {
  const s = { ...piece(), ...createKitchenDesign(PLATFORM_STUDIO, 'upper', undefined, true), w: 80, doors: 'hinged', fronts: { leaves: { '0.0': { leaves: 1 } } } } as EditorDesign;
  assert.deepEqual(hung(s), ['0.0: 1']);
  assert.deepEqual(offersOf(s).faults, []);
  assert.equal(leafCountProblem(PLATFORM_STUDIO, { ...s, fronts: {} }, widths(s), '0.0.0', 1), undefined);
  const wide = { ...s, w: 140, fronts: {} } as EditorDesign;
  assert.deepEqual(offersOf(wide).faults.map(f => [f.problem, f.leaves]), [['wide', 2]], 'a pair too wide is too wide everywhere');
});

test('under a slope a bay is as tall as the slope over it, as its door is cut, never as the whole piece', () => {
  const shape = { template: 'sloped' as const, top: [{ x: 0, y: 120 }, { x: 200, y: 250 }, { x: 300, y: 250 }] };
  const s = piece({ w: 300, h: 250, n: 4, shape }), { offers, misfits } = offersOf(s);
  assert.deepEqual([offers.map(o => o.key), misfits.map(m => [m.key, m.problem])], [['0.0', '1.0'], ['2.0', '3.0'].map(k => [k, 'tall'])]);
  for (const { area, top } of offers.concat(misfits as never)) {
    const cut = Math.max(...doorTop(PLATFORM_STUDIO, s, area.x0, area.x1).map(p => p.y));
    assert.equal(area.y1, cut, 'as high as its door is cut');
    assert.ok(top.every(p => p.y <= area.y1 + .01), 'its outline ends where it does');
  }
  const low = offers[0]!;
  assert.ok(low.area.y1 < 170 && low.top[0]!.y < low.top.at(-1)!.y - 30, 'the outline runs up along the slope');
  assert.deepEqual(hung(put(s)), ['0.0: 2', '1.0: 2']);
});
