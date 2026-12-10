import assert from 'node:assert/strict';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { SpecBuild } from '../../src/application/spec/build-from-spec';
import { activeCatalog, installedCatalogSource } from '../../src/domain/catalog/active-catalog';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../src/domain/spec/design-spec';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { buildInBackground } from '../../src/presentation/experience/spec-worker-client';

test('the spec worker refuses jobs before install and builds with the page’s catalog', async t => {
  const replies: { id: number; result: SpecBuild | null }[] = [];
  const scope = {
    onmessage: (_event: { data: unknown }) => {},
    postMessage: (message: typeof replies[number]) => { replies.push(message); },
  };
  const globals = globalThis as unknown as typeof scope;
  const oldMessage = globals.onmessage, oldPost = globals.postMessage;
  t.after(() => { globals.onmessage = oldMessage; globals.postMessage = oldPost; });
  Object.assign(globals, scope);
  await import('../../src/presentation/experience/spec-worker');
  const spec = { specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 120 }] } satisfies DesignSpec;
  const send = (data: unknown) => globals.onmessage({ data });
  send({ id: 1, spec });
  assert.equal(replies.length, 1);
  assert.deepEqual(replies[0], { id: 1, result: null });
  assert.equal(installedCatalogSource(), undefined);

  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
  // A business that offers wardrobes (B23: kitchen-studio's spec builds no wardrobe).
  const catalog = { business: 'minimal', profile };
  send({ catalog });
  assert.equal(activeCatalog().business, catalog.business);
  assert.deepEqual(installedCatalogSource(), catalog);
  send({ id: 2, spec });
  const result = replies[1]?.result;
  assert.ok(result?.ok);
  // Design specs currently build wardrobes. Verify the fixture's wardrobe defaults on the worker's saved design.
  const materials = result.project.wardrobes[0]?.materials;
  assert.equal(materials?.carcassDecorId, profile.collections!.materials!.defaults!.carcass!.wardrobe);
  assert.equal(materials?.handleKind, profile.collections!.handles!.defaults!.fronts!.wardrobe);

  const messages: unknown[] = [];
  class FakeWorker {
    onmessage?: (event: { data: unknown }) => void;
    postMessage(data: unknown) {
      messages.push(data);
      if (messages.length === 2) this.onmessage?.({ data: { id: 1, result } });
    }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: FakeWorker });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Worker', original);
    else Reflect.deleteProperty(globalThis, 'Worker');
  });
  assert.strictEqual(await buildInBackground(spec, furnitureOffer(catalogPort(activeCatalog()))), result);
  assert.deepEqual(messages, [{ catalog }, { id: 1, spec }]);
});
