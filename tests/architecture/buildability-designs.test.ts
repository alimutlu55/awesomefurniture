import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { goldenWardrobes, welcomeSpaces } from './rule-fixtures';
import { make, proposals, say } from './buildability-cases';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { makePiece } from '../../src/domain/make/make-parts';
import { JOINT_SYSTEMS } from '../../src/domain/make/make-construction';

/** Buildability (buildability.test.ts) over the designs the app makes itself: the golden wardrobes, the welcome spaces, low pieces. */

test('buildable as set out: the golden wardrobes and every welcome space, in every joint system', () => {
  for (const [name, design] of goldenWardrobes()) for (const joints of JOINT_SYSTEMS) for (const doors of ['none', 'hinged'] as const) {
    assert.deepEqual(say(make({ ...design, doors, construction: { joints, back: joints === 'cam' ? 'grooved' : 'nailed' } })!), [], `${name}, ${joints}, doors ${doors}`);
  }
  for (const [name, input] of welcomeSpaces()) for (const p of placePieces(input)) {
    const mp = makePiece(input, p.id);
    if (mp) assert.deepEqual(say(mp), [], `${name} ${p.mark}`);
  }
});

test('buildable as set out: Auto design for low pieces (chests, sideboards, TV units), with and without doors', () => {
  // Real sizes people planned and got nothing for (analytics, November 2026), and the low pieces around them.
  let pieces = 0;
  for (const [w, h, d] of [[60, 75, 40], [200, 62.2, 60], [120, 90, 45], [150, 80, 35], [180, 50, 40], [100, 110, 50]] as const)
    for (const doors of ['none', 'hinged'] as const) {
      const designs = proposals(w, h, d, 'regular', doors);
      assert.ok(designs.length > 0, `${w} × ${h} × ${d}, doors ${doors}: Auto design proposes something`);
      designs.forEach((design, k) => {
        for (const joints of JOINT_SYSTEMS) {
          const mp = make({ ...design, construction: { joints, back: joints === 'dowel' ? 'grooved' : 'nailed' } })!;
          assert.deepEqual(say(mp), [], `${w} × ${h} × ${d}, doors ${doors}, proposal ${k}, ${joints}`);
          pieces++;
        }
      });
    }
  assert.ok(pieces >= 60, `${pieces} pieces checked`);
});
