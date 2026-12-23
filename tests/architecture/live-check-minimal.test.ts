import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { liveCheck, PASSES, passes, sceneWith } from './live-check-fixtures';

/** B32 with minimal installed (own file: it installs a catalog for the whole process). minimal's wardrobe has a styled
 * (Shaker) front, which the cutting list names with its style: the list check counts Make's parts the same way. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'minimal', profile });

/** A 100 cm wardrobe, one bay, hinged doors, added as the editor adds it. */
const hingedWardrobe = (plinthHeight?: number) => sceneWith(commands => {
  const added = commands.addCabinet();
  assert.ok(added);
  Object.assign(added.state, { w: 100, n: 1, wt: [1], doors: 'hinged' }, plinthHeight === undefined ? {} : { plinthHeight });
}, testCatalog).input();

test('minimal · a 100 cm wardrobe, one bay, hinged doors, passes the evaluation, the gate and the release', () => {
  assert.deepEqual(passes(liveCheck(hingedWardrobe(), 1, testCatalog)), PASSES);
});

test('minimal · the same wardrobe at a 3 cm plinth is blocked by its method limit, naming Plinth frame, in all three', () => {
  const check = liveCheck(hingedWardrobe(3), 1, testCatalog);
  const limit = 'W1 Plinth height 3 cm cannot be built on Plinth frame (5 cm or more; 0 for none)';
  assert.ok(check.blockers.includes('manufacturing:method-limit:W1:plinthHeight'), JSON.stringify(check.blockers));
  assert.ok(check.titles.includes(limit));
  assert.equal(check.gate, false);
  assert.equal(check.ready, false);
  assert.ok(check.release.includes(limit), JSON.stringify(check.release));
});
