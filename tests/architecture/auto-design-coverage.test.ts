import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { upperShelfHeight, wholeBoxBands } from '../../src/planner/domain/upper-shelf';

/** Auto design on the wardrobe a person reported (132.4 × 259.8 × 60 cm, ten dresses and coats, five of them heavy,
 * ten pairs of shoes): every idea used to hold no dresses at all, only shelves and shoe racks. */

const reported = { w: 132.4, h: 259.8, d: 60, reach: 185, longDrop: 160, upper: 'fill', drawers: 'auto', density: 'comfort', growth: 15,
  needs: { short: 0, long: 10, pants: 0, folded: 0, shoes: 10, small: 0, handbags: 0 }, jackets: 0, coats: 5,
  carcass: { panel: 1.8, shelf: 1.8, floor: 9.8 } };

test('dresses and coats get a rail in every idea for the reported wardrobe', () => {
  for (const coats of [0, 3, 5, 10]) {
    const plans = generateDesignedLayouts(PLATFORM_STUDIO, { ...reported, coats });
    assert.ok(plans.length >= 2, `${coats} heavy coats: ${plans.length} ideas`);
    for (const plan of plans) assert.ok((plan.metrics.capacities.long ?? 0) > 0, `${coats} heavy coats: ${plan.title} holds no dresses or coats`);
  }
});

test('the best idea for the reported wardrobe sizes a bay for the coats and keeps the shoes', () => {
  // An 80 cm bay holds nine coats at a heavy coat's spacing; the rest of the width takes the shoes.
  const best = generateDesignedLayouts(PLATFORM_STUDIO, reported)[0]!;
  assert.ok((best.metrics.capacities.long ?? 0) >= 8, `holds ${best.metrics.capacities.long} dresses and coats`);
  assert.ok((best.metrics.capacities.shoes ?? 0) >= 8, `holds ${best.metrics.capacities.shoes} pairs of shoes`);
});

test('a wardrobe that takes the coats or the shoes, not both, offers each', () => {
  // 60 and 80 cm wide: a rail at reach leaves no room for shoe tiers under the dresses, and no second bay takes them.
  for (const w of [60, 80]) {
    const plans = generateDesignedLayouts(PLATFORM_STUDIO, { ...reported, w, h: 230 });
    assert.ok(plans.some(p => (p.metrics.capacities.long ?? 0) > 0), `${w} cm: no idea holds the dresses and coats`);
    assert.ok(plans.some(p => (p.metrics.capacities.shoes ?? 0) > 0), `${w} cm: no idea holds the shoes`);
  }
});

test('the upper line leaves a band that whole box compartments fill', () => {
  // 2482 mm inside: at 1812 the band is 670 mm, more than one 650 mm compartment, less than two of 340 mm.
  assert.equal(wholeBoxBands(1812, 1752, 2142, 2482, 340, 650), 1802);
  // A band one compartment fills stays where it is.
  assert.equal(wholeBoxBands(1812, 1752, 2142, 2442, 340, 650), 1812);
  // No line within the limits leaves a whole band: the preferred line stays.
  assert.equal(wholeBoxBands(1812, 1812, 1812, 2482, 340, 650), 1812);
  assert.equal(upperShelfHeight(reported), 1802);
});

/** Pieces across sizes and lists where every category asked for can be stored: Auto design always has ideas, and the
 * best one never leaves a category with nothing (a trade-off may hold fewer of something, never none of it). Each of
 * these once got no idea, or an idea that dropped a category. */
const LISTS = {
  everyday: { short: 24, long: 6, pants: 12, folded: 30, shoes: 8, small: 30 },
  coats: { short: 0, long: 10, pants: 0, folded: 0, shoes: 0, small: 0 },
  overfull: { short: 60, long: 20, pants: 30, folded: 80, shoes: 30, small: 60 },
};
const CASES: [keyof typeof LISTS, number, number, number, number][] = [
  // list, width, height, depth, heavy coats
  ['everyday', 45, 240, 60, 2],
  ['everyday', 100, 230, 60, 2],
  ['everyday', 300, 200, 60, 2],
  ['coats', 100, 200, 60, 0],
  ['coats', 132.4, 250, 45, 0],
  ['overfull', 132.4, 230, 60, 5],
];
for (const [list, w, h, d, coats] of CASES) test(`ideas for ${list} in ${w} × ${h} × ${d} keep every category that fits`, () => {
  const needs = LISTS[list], plans = generateDesignedLayouts(PLATFORM_STUDIO, { ...reported, w, h, d, coats, jackets: 0, needs });
  assert.ok(plans.length > 0, 'no idea');
  const inner = w - 3.6, front = d < 55, hangs = inner >= (front ? 55 : 45);
  for (const [key, count] of Object.entries(needs)) {
    if (!count || ((key === 'short' || key === 'long') && !hangs)) continue;
    assert.ok((plans[0]!.metrics.capacities[key] ?? 0) > 0, `the best idea holds no ${key}`);
  }
});
