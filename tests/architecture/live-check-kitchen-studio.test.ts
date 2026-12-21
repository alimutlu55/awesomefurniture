import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { liveCheck, PASSES, passes, sceneWith } from './live-check-fixtures';

/** B32 with kitchen-studio installed (own file: it installs a catalog for the whole process): its own unit type Base 45
 * (`b:kitchen-studio:b45`) is checked live as any unit is, and a run of it beside platform base units passes. */
const OWN_ID = 'b:kitchen-studio:b45';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'kitchen-studio', profile });
const testKnown = studioContext(testCatalog);

/** The unit B45, at `w`, with `shelves` shelf boards on pins put in as Add fitting › Shelf puts them. */
const b45 = (w?: number, shelves = 0) => sceneWith(commands => {
  const added = commands.addKitchenUnit(OWN_ID);
  assert.ok(added);
  assert.equal(added.state.w, 45);
  if (w !== undefined) added.state.w = w;
  const port = catalogPort(testCatalog), said: string[] = [];
  const design = createDesignCommands(testKnown, () => added.state, { report: (message: string) => said.push(message) }, { fittings: undefined, items: port, limits: port.limits });
  for (let i = 0; i < shelves; i++) { design.addMod('shelf'); assert.ok(design.setDividerHold(i, 'pins'), said.join('; ')); }
  assert.equal(added.state.dividers.length, shelves, said.join('; '));
}, testCatalog).input();

test('kitchen-studio · the own unit B45 at 45 cm passes all three', () => {
  assert.deepEqual(passes(liveCheck(b45(), 1, testCatalog)), PASSES);
});

test('kitchen-studio · the same unit at 100 cm is blocked by its shelf span in all three', () => {
  // Empty, it has no shelf to span the bay.
  assert.deepEqual(passes(liveCheck(b45(100), 1, testCatalog)), PASSES);
  const check = liveCheck(b45(100, 2), 1, testCatalog);
  // Both of its shelves on pins span the widened bay; nothing else blocks it.
  assert.equal(check.blockers.length, 2);
  assert.ok(check.blockers.every(id => id.startsWith('manufacturing:shelf-span:K1:')), check.blockers.join());
  assert.deepEqual(check.titles, ['K1 Shelf spans 954 mm', 'K1 Shelf spans 954 mm']);
  assert.equal(check.gate, false);
  assert.equal(check.ready, false);
  assert.deepEqual(check.release, ['K1 Shelf spans 954 mm', 'K1 Shelf spans 954 mm'], 'BLOCKING on the check sheet');
});

test('kitchen-studio · a run of B45, base and base passes all three', () => {
  const { input } = sceneWith(commands => { for (const unit of [OWN_ID, 'base', 'base']) assert.ok(commands.addKitchenUnit(unit)); }, testCatalog);
  for (const piece of [1, 2, 3]) assert.deepEqual(passes(liveCheck(input(), piece, testCatalog)), PASSES, `piece ${piece}`);
});
