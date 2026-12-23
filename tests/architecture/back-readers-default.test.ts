import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pieceRunner } from '../../src/catalogue/domain/hardware/piece-runner';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import {
  backFaceOf, baseDepthOf, depthForFitting, interiorDepth, partitionDepthOf, partitionSetbackFor, wardrobeBackThickness,
} from '../../src/furniture/domain/wardrobe/carcass';
import { fittingDepthOf } from '../../src/furniture/domain/wardrobe/door-fit';
import { drawerExtension, drawerTravel } from '../../src/furniture/domain/wardrobe/drawer-runners';
import { drawerPull } from '../../src/build/domain/front-motions';

/** B12 (d) moved the readers that assumed a 6 mm nailed back onto the piece's own back. On a default piece (6 mm back,
 * nailed, 5 mm partition setback, 14 mm fitting setback) every one of them gives exactly what it gave before. */

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
const cases = [
  { name: 'default wardrobe', design: createInitialDesign(), d: 60, part: [.6, 59.5], fit: 58, interior: 59.4 },
  { name: 'kitchen base unit', design: createKitchenDesign(PLATFORM_STUDIO, 'base'), d: 58, part: [.6, 57.5], fit: 56, interior: 57.4 },
];

for (const c of cases) test(`${c.name}: the back readers give today's values`, () => {
  const { design } = c;
  assert.equal(design.d, c.d);
  near(wardrobeBackThickness(PLATFORM_STUDIO, design), .6, 'back thickness');
  near(backFaceOf(PLATFORM_STUDIO, design), .6, 'back face');
  const part = partitionDepthOf(PLATFORM_STUDIO, design), base = baseDepthOf(PLATFORM_STUDIO, design);
  near(part.z0, c.part[0]!, 'partition rear'); near(part.z1, c.part[1]!, 'partition front');
  near(base.z0, c.part[0]!, 'base rear'); near(base.z1, c.part[1]!, 'base front');
  near(fittingDepthOf(PLATFORM_STUDIO, design).depth, c.fit, 'fitting depth');
  near(interiorDepth(PLATFORM_STUDIO, design), c.interior, 'interior depth');
  near(depthForFitting(PLATFORM_STUDIO, c.fit, design), c.d, 'depth for a fitting is the inverse of fitting depth');
  const runner = pieceRunner(PLATFORM_STUDIO, design);
  assert.equal(drawerExtension(runner, design.d, backFaceOf(PLATFORM_STUDIO, design)), 55, 'drawer runner');
  assert.equal(drawerPull(PLATFORM_STUDIO, design), drawerTravel(runner, 55), 'drawer pull in the 3D view');
  near(partitionSetbackFor(design), .5, 'D4 partition line with no hinged doors');
});
