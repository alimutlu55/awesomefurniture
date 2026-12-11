import assert from 'node:assert/strict';
import test from 'node:test';
import { activeCatalog, installedCatalogSource } from '../../src/domain/catalog/active-catalog';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { planInBackground } from '../../src/presentation/editor/planner-worker-client';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { withRegistryItems } from '../../src/domain/catalog/registry-items';
import { completeProfile } from '../helpers/complete-profile';
const platform = catalogPort(platformCatalog());

test('the planner worker requires a catalog before accepting a job', async t => {
  const replies: unknown[] = [];
  const scope = {
    onmessage: (_event: { data: unknown }) => {},
    postMessage: (message: unknown) => { replies.push(message); },
  };
  const globals = globalThis as unknown as typeof scope;
  const oldMessage = globals.onmessage, oldPost = globals.postMessage;
  t.after(() => { globals.onmessage = oldMessage; globals.postMessage = oldPost; });
  Object.assign(globals, scope);
  await import('../../src/presentation/editor/planner-worker');
  // Nothing is installed yet: the job's piece is made and planned from the registries' own items (B87), as a resolve does.
  const cfg = withRegistryItems(platformCatalog().business, [], () => createWardrobeGeometry(() => createEditorState(platform)).plannerConfig());
  const send = (data: unknown) => globals.onmessage({ data });
  send({ id: 1, cfg });
  assert.deepEqual(replies, [{ id: 1, result: null }]);
  assert.equal(installedCatalogSource(), undefined);

  const catalog = { business: 'planner-shop', profile: completeProfile() };
  send({ catalog });
  assert.equal(activeCatalog().business, catalog.business);
  assert.deepEqual(installedCatalogSource(), catalog);
  send({ id: 2, cfg });
  assert.ok(Array.isArray((replies[1] as { result: unknown }).result));

  const messages: unknown[] = [];
  class FakeWorker {
    onmessage?: (event: { data: unknown }) => void;
    postMessage(data: unknown) {
      messages.push(data);
      if (messages.length === 2) this.onmessage?.({ data: { id: 1, result: [] } });
    }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: FakeWorker });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Worker', original);
    else Reflect.deleteProperty(globalThis, 'Worker');
  });
  assert.deepEqual(await planInBackground(cfg), []);
  assert.deepEqual(messages, [{ catalog }, { id: 1, cfg }]);
});
