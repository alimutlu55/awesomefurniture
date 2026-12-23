import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { offerThreads } from '../../src/app/background-threads';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import type { SpecBuild } from '../../src/spec/application/build-from-spec';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../src/spec/domain/design-spec';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { buildInBackground } from '../../src/spec/presentation/spec-worker-client';
import { PLATFORM_OFFER } from './platform-offer';

offerThreads();

test('the spec worker refuses jobs before it has a source and builds with the catalog it resolves from the page’s', async t => {
  const replies: { id: number; result: SpecBuild | null }[] = [];
  const scope = {
    onmessage: (_event: { data: unknown }) => {},
    postMessage: (message: typeof replies[number]) => { replies.push(message); },
  };
  const globals = globalThis as unknown as typeof scope;
  const oldMessage = globals.onmessage, oldPost = globals.postMessage;
  t.after(() => { globals.onmessage = oldMessage; globals.postMessage = oldPost; });
  Object.assign(globals, scope);
  await import('../../src/app/spec-worker');
  const spec = { specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 120 }] } satisfies DesignSpec;
  const send = (data: unknown) => globals.onmessage({ data });
  send({ id: 1, spec });
  assert.equal(replies.length, 1);
  assert.deepEqual(replies[0], { id: 1, result: null });

  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
  // A business that offers wardrobes (B23: kitchen-studio's spec builds no wardrobe).
  const catalog = { business: 'minimal', profile };
  send({ catalog });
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
    terminate() {}
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: FakeWorker });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Worker', original);
    else Reflect.deleteProperty(globalThis, 'Worker');
  });
  // The page's side: the worker is started with the source of the page's catalog, which the offer's port carries.
  const page = createSpecOffer(studioContext(catalogFromSource(catalog), catalog));
  assert.strictEqual(await buildInBackground(spec, page), result);
  assert.deepEqual(messages, [{ catalog }, { id: 1, spec }]);
});

test('a spec built in the background for one studio is never the answer for another', async () => {
  // In place (no worker, as in tests): each studio's own build, though the spec is the same.
  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
  const minimal = createSpecOffer(studioContext(catalogFromSource({ business: 'minimal', profile })));
  const attic = { specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 200, shape: 'attic' }] } as DesignSpec;
  assert.equal((await buildInBackground(attic, PLATFORM_OFFER))?.ok, true, 'the platform builds an attic wardrobe');
  assert.equal((await buildInBackground(attic, minimal))?.ok, false, 'minimal does not offer the attic shape');
  assert.equal((await buildInBackground(attic, PLATFORM_OFFER))?.ok, true, 'the platform\'s build is still its own');
});
