import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { liveCheck, PASSES, passes, sceneWith } from './live-check-fixtures';

/** B32 with kitchen-studio installed (own file: it installs a catalog for the whole process): its own unit type Base 45
 * (`b:kitchen-studio:b45`) is checked live as any unit is, and a run of it beside platform base units passes. */
const OWN_ID = 'b:kitchen-studio:b45';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8'));
installCatalog({ business: 'kitchen-studio', profile });

const b45 = (w?: number) => sceneWith(commands => {
  const added = commands.addKitchenUnit(OWN_ID);
  assert.ok(added);
  assert.equal(added.state.w, 45);
  if (w !== undefined) added.state.w = w;
}).input();

test('kitchen-studio · the own unit B45 at 45 cm passes all three', () => {
  assert.deepEqual(passes(liveCheck(b45(), 1)), PASSES);
});

test('kitchen-studio · the same unit at 100 cm is blocked by its shelf span in all three', () => {
  const check = liveCheck(b45(100), 1);
  // Both of its shelves (boards 5 and 6) span the widened bay; nothing else blocks it.
  assert.deepEqual(check.blockers, ['manufacturing:shelf-span:K1:5', 'manufacturing:shelf-span:K1:6']);
  assert.deepEqual(check.titles, ['K1 Shelf spans 954 mm', 'K1 Shelf spans 954 mm']);
  assert.equal(check.gate, false);
  assert.equal(check.ready, false);
  assert.deepEqual(check.release, ['K1 Shelf spans 954 mm', 'K1 Shelf spans 954 mm'], 'BLOCKING on the check sheet');
});

test('kitchen-studio · a run of B45, base and base passes all three', () => {
  const { input } = sceneWith(commands => { for (const unit of [OWN_ID, 'base', 'base']) assert.ok(commands.addKitchenUnit(unit)); });
  for (const piece of [1, 2, 3]) assert.deepEqual(passes(liveCheck(input(), piece)), PASSES, `piece ${piece}`);
});
