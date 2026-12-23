import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { offeredItem } from '../../src/catalogue/domain/offered-item';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());

/** B68: one rule, "offered", behind every command that sets an item id. */
const minimal = (() => {
  const text = readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8');
  const resolved = resolveCatalog(deserializeBusinessProfile(text), { business: 'minimal' });
  if (resolved.ok === false) throw new Error('minimal does not resolve');
  return resolved.catalog;
})();

test('on the platform every known id of every collection is offered', () => {
  const port = platformPort;
  for (const collection of COLLECTIONS) {
    for (const entry of port.all(collection.key as never)) {
      const result = offeredItem(port, collection.key as never, entry.id);
      assert.equal(result.ok, true, `${collection.key}: ${entry.id}`);
    }
  }
});

test('minimal: slab is refused by its label, shaker is taken', () => {
  for (const items of [studioContext(minimal), studioContext(minimal)]) {
    assert.deepEqual(offeredItem(items, 'front-styles', 'slab'), { ok: false, message: 'Slab is not offered here.' });
    const taken = offeredItem(items, 'front-styles', 'shaker');
    assert.equal(taken.ok, true);
    assert.equal(taken.ok && taken.entry.id, 'shaker');
  }
});

test('an id no catalog knows is named by itself, as is one the items do not know', () => {
  assert.deepEqual(offeredItem(studioContext(minimal), 'front-styles', 'nope'), { ok: false, message: 'nope is not offered here.' });
  const knowsNothing = { offered: studioContext(minimal).offered, get: () => undefined };
  assert.deepEqual(offeredItem(knowsNothing, 'front-styles', 'slab'), { ok: false, message: 'slab is not offered here.' });
});
