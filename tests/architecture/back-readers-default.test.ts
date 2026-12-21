import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import {
  backFaceOf, baseDepthOf, depthForFitting, interiorDepth, partitionDepthOf, partitionSetbackFor, wardrobeBackThickness,
} from '../../src/domain/wardrobe/carcass';
import { fittingDepthOf } from '../../src/domain/wardrobe/door-layout';
import { drawerExtension } from '../../src/domain/wardrobe/drawer-runners';
import { drawerTravel } from '../../src/domain/wardrobe/drawer-mechanism';
import { drawerPull } from '../../src/domain/make/front-motions';

/** B12 (d) moved the readers that assumed a 6 mm nailed back onto the piece's own back. On a default piece (6 mm back,
 * nailed, 5 mm partition setback, 14 mm fitting setback) every one of them gives exactly what it gave before. */

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
const cases = [
  { name: 'default wardrobe', design: createInitialDesign(), d: 60, part: [.6, 59.5], fit: 58, interior: 59.4 },
  { name: 'kitchen base unit', design: createKitchenDesign('base', PLATFORM_KNOWN), d: 58, part: [.6, 57.5], fit: 56, interior: 57.4 },
];

for (const c of cases) test(`${c.name}: the back readers give today's values`, () => {
  const { design } = c;
  assert.equal(design.d, c.d);
  near(wardrobeBackThickness(design, PLATFORM_KNOWN), .6, 'back thickness');
  near(backFaceOf(design, PLATFORM_KNOWN), .6, 'back face');
  const part = partitionDepthOf(design, PLATFORM_KNOWN), base = baseDepthOf(design, PLATFORM_KNOWN);
  near(part.z0, c.part[0]!, 'partition rear'); near(part.z1, c.part[1]!, 'partition front');
  near(base.z0, c.part[0]!, 'base rear'); near(base.z1, c.part[1]!, 'base front');
  near(fittingDepthOf(design, PLATFORM_KNOWN).depth, c.fit, 'fitting depth');
  near(interiorDepth(design, PLATFORM_KNOWN), c.interior, 'interior depth');
  near(depthForFitting(c.fit, design, PLATFORM_KNOWN), c.d, 'depth for a fitting is the inverse of fitting depth');
  assert.equal(drawerExtension(design.d, backFaceOf(design, PLATFORM_KNOWN)), 55, 'drawer runner');
  assert.equal(drawerPull(design, PLATFORM_KNOWN), drawerTravel(55), 'drawer pull in the 3D view');
  near(partitionSetbackFor(design), .5, 'D4 partition line with no hinged doors');
});
