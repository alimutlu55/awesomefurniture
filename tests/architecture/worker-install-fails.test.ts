import assert from 'node:assert/strict';
import test from 'node:test';
import { activeCatalog, installedCatalogSource } from '../../src/domain/catalog/active-catalog';
import { NO_CATALOG } from '../../src/domain/catalog/installed-items';

/**
 * B87: a browser worker whose install throws (the catalog the page sent does not resolve there) has no catalog: every job
 * answers null, and the page, told by the worker's `onerror`, plans and builds in place. Own file: the second half
 * installs the platform's catalog for the page's side.
 */
const BAD = { business: 'broken-shop', profile: { schemaVersion: 2 } };
type Scope = { onmessage: (event: { data: unknown }) => void; postMessage: (message: unknown) => void };

async function workerAfterFailedInstall(load: () => Promise<unknown>, job: Record<string, unknown>): Promise<unknown[]> {
  const replies: unknown[] = [];
  const globals = globalThis as unknown as Scope;
  const old = { onmessage: globals.onmessage, postMessage: globals.postMessage };
  globals.postMessage = message => { replies.push(message); };
  try {
    await load();
    const onmessage = globals.onmessage;
    // In a browser the throw ends the message handler and fires the worker's error event on the page.
    assert.throws(() => onmessage({ data: { catalog: BAD } }), /Invalid catalog: schemaVersion/);
    onmessage({ data: { id: 7, ...job } });
  } finally {
    Object.assign(globals, old);
  }
  return replies;
}

test('a planner or spec worker whose install throws answers null to every job and installs nothing', async () => {
  assert.deepEqual(await workerAfterFailedInstall(() => import('../../src/presentation/editor/planner-worker'), { cfg: {} }), [{ id: 7, result: null }]);
  assert.deepEqual(await workerAfterFailedInstall(() => import('../../src/presentation/experience/spec-worker'), { spec: { specVersion: 1 } }), [{ id: 7, result: null }]);
  assert.equal(installedCatalogSource(), undefined);
  assert.throws(() => activeCatalog(), { message: NO_CATALOG });
});

test('the page plans and builds in place once its worker fails', async t => {
  await import('../helpers/install-platform');
  const { createEditorState } = await import('../../src/application/projects/editor-state');
  const { createWardrobeGeometry } = await import('../../src/domain/geometry/wardrobe-geometry.js');
  const { catalogPort } = await import('../../src/domain/catalog/catalog-port');
  const { specOffer } = await import('../../src/application/spec/build-from-spec');
  const { planInBackground } = await import('../../src/presentation/editor/planner-worker-client');
  const { buildInBackground } = await import('../../src/presentation/experience/spec-worker-client');
  // A worker whose install throws: it takes the catalog, then fires its error event on the page.
  const started: string[] = [];
  class FailingWorker {
    onerror?: () => void;
    constructor(url: URL) { started.push(url.pathname.split('/').pop()!); }
    postMessage(data: { catalog?: unknown }) { if (data.catalog) setTimeout(() => this.onerror?.(), 0); }
    terminate() {}
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: FailingWorker });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Worker', original);
    else Reflect.deleteProperty(globalThis, 'Worker');
  });

  const cfg = createWardrobeGeometry(() => createEditorState(catalogPort(activeCatalog()))).plannerConfig();
  const planned = planInBackground(cfg);
  assert.ok(planned, 'a worker is started once a catalog is installed');
  assert.equal(await planned, null, 'the waiting plan is answered null: the caller plans in place');
  assert.equal(planInBackground(cfg), null, 'later plans are planned in place');

  const spec = { specVersion: 1, wardrobes: [{ width: 100, height: 200, depth: 60 }] } as const;
  assert.equal(await buildInBackground(spec, specOffer(activeCatalog())), null, 'the waiting build is answered null');
  const built = await buildInBackground(spec, specOffer(activeCatalog()));
  assert.ok(built?.ok, 'a later build is built in place');
  assert.deepEqual(started, ['planner-worker.ts', 'spec-worker.ts']);
});
