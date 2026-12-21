// The studio context: what a business's profile resolves to for code that reads it, one object, built where a runtime
// starts and never shared between runtimes or posted to a worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { knownItems } from '../../src/domain/catalog/known-items';
import { requireStudioCtx, studioContext } from '../../src/domain/catalog/studio-context';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { PLATFORM_CATALOG, PLATFORM_SOURCE, PLATFORM_STUDIO } from '../helpers/platform-catalog';

const joineryCatalog = () => catalogFromSource({ business: 'joinery', assets: '/businesses/joinery/',
  profile: deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8')) });

test('a context answers what the port and the items answered', () => {
  const ctx = studioContext(PLATFORM_CATALOG, PLATFORM_SOURCE), items = knownItems(PLATFORM_CATALOG);
  for (const key of PLATFORM_CATALOG.collections.keys) {
    assert.deepEqual(ctx.all(key).map(e => e.id), items.all(key).map(e => e.id), key);
    assert.deepEqual(ctx.offered(key).map(e => e.id), items.offered(key).map(e => e.id), key);
  }
  assert.equal(ctx.business, PLATFORM_CATALOG.business);
  assert.equal(ctx.source, PLATFORM_SOURCE);
  assert.equal(ctx.defaultMethod('base', 'wardrobe'), PLATFORM_CATALOG.methods.defaultFor('base', 'wardrobe'));
});

test('two contexts answer independently, interleaved', () => {
  const a = studioContext(PLATFORM_CATALOG), b = studioContext(joineryCatalog());
  assert.equal(b.has('materials', 'b:joinery:oak-19'), true);
  assert.equal(a.has('materials', 'b:joinery:oak-19'), false);
  assert.equal(b.has('materials', 'b:joinery:oak-19'), true);
});

test('a context is never what a worker message carries', () => {
  assert.throws(() => structuredClone(studioContext(PLATFORM_CATALOG)));
  assert.doesNotThrow(() => structuredClone(PLATFORM_SOURCE));
});

test('requireStudioCtx refuses what is not a context', () => {
  assert.throws(() => requireStudioCtx(undefined, 'createX'), /createX needs the studio context\./);
  assert.throws(() => requireStudioCtx(knownItems(PLATFORM_CATALOG), 'createX'), /needs the studio context/);
  assert.equal(requireStudioCtx(PLATFORM_STUDIO, 'createX'), PLATFORM_STUDIO);
});
