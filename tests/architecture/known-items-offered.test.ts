import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { offeredIds } from '../../src/furniture/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/** B67: `StudioContext.offered` names what a business offers, so the spec's and the guide's texts list it. */
const FRONT_COLLECTIONS = ['front-styles', 'front-overlays', 'hinges', 'handles', 'handle-finishes', 'materials'] as const;

test('on the platform, offered equals all in every front collection, in the same order', () => {
  const known = platformStudio();
  for (const collection of FRONT_COLLECTIONS) {
    assert.deepEqual(known.offered(collection).map(e => e.id), known.all(collection).map(e => e.id), collection);
    assert.ok(known.offered(collection).length > 0, collection);
  }
});

test('offeredIds joins the offered ids, kept by an optional test on the item', () => {
  const known = platformStudio();
  assert.equal(offeredIds(known, 'front-overlays'), 'full, half, inset');
  assert.equal(offeredIds(known, 'hinges'), 'standard, wide, widest, zero, thick, glass, corner');
  assert.equal(offeredIds(known, 'hinges', h => h.role === 'thick'), 'thick');
});

test('under a business, offered is a subset of all and leaves out what it does not offer', () => {
  const text = readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8');
  const resolved = resolveCatalog(deserializeBusinessProfile(text), { business: 'minimal' });
  assert.ok(resolved.ok);
  const known = studioContext(resolved.catalog);
  assert.equal(offeredIds(known, 'front-styles'), 'shaker');
  assert.equal(offeredIds(known, 'handles'), 'knob');
  assert.ok(known.has('front-styles', 'slab'), 'slab stays known');
  for (const collection of FRONT_COLLECTIONS) {
    const all = new Set(known.all(collection).map(e => e.id));
    for (const entry of known.offered(collection)) assert.ok(all.has(entry.id), `${collection}: ${entry.id}`);
  }
});
