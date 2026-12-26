import assert from 'node:assert/strict';
import test from 'node:test';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry.js';
import { isFixture } from '../../src/design/domain/kitchen/kitchen-units';
import { studioObstacles } from '../../src/layout/domain/pieces/room-things';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { PRACTICE_DESIGNS, practiceDesign } from '../helpers/practice-designs';

/** anyCollides works the panels and strips out once for all; it says what asking each cabinet by itself says. */
for (const name of PRACTICE_DESIGNS) test(`${name}: whether any cabinet collides is the same asked at once or one by one, as it stands and with one pushed`, async () => {
  const { scene } = await practiceDesign(name), said = new Set<boolean>();
  for (let k = 0; k < 24; k++) {
    const solids = structuredClone(scene.wardrobes).filter(p => !isFixture(p.state)), pushed = solids[k % solids.length]!;
    if (k) pushed[k % 2 ? 'x' : 'z'] += [.01, -.5, 5, -12, 40][k % 5]!;
    const geometry = createCabinetGeometry(PLATFORM_STUDIO, () => solids, () => studioObstacles(PLATFORM_STUDIO, scene.studio)), once = geometry.anyCollides();
    assert.equal(once, solids.some(p => geometry.cabinetCollides(p)), `${pushed.id} pushed, step ${k}`);
    said.add(once);
  }
  assert.deepEqual([...said].sort(), [false, true], 'both answers were met');
});
