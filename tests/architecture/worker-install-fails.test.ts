import assert from 'node:assert/strict';
import test from 'node:test';
import { offerThreads } from '../../src/app/background-threads';

/**
 * B87: a browser worker whose catalog does not resolve from the source the page sent has none: every job answers null,
 * and the page, told by the worker's `onerror`, plans and builds in place.
 */
offerThreads();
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

test('a planner or spec worker whose catalog does not resolve answers null to every job', async () => {
  assert.deepEqual(await workerAfterFailedInstall(() => import('../../src/app/planner-worker'), { cfg: {} }), [{ id: 7, result: null }]);
  assert.deepEqual(await workerAfterFailedInstall(() => import('../../src/app/spec-worker'), { spec: { specVersion: 1 } }), [{ id: 7, result: null }]);
});

test('the page plans and builds in place once its worker fails', async t => {
  const { PLATFORM_STUDIO } = await import('../helpers/platform-catalog');
  const { createEditorState } = await import('../../src/furniture/application/projects/editor-state');
  const { createWardrobeGeometry } = await import('../../src/furniture/domain/geometry/wardrobe-geometry.js');
  const { createSpecOffer } = await import('../../src/spec/application/spec-offer');
  const { planInBackground } = await import('../../src/planner/presentation/planner-worker-client');
  const { buildInBackground } = await import('../../src/spec/presentation/spec-worker-client');
  // A worker whose catalog does not resolve: it takes the source, then fires its error event on the page.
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

  const cfg = createWardrobeGeometry(PLATFORM_STUDIO, () => createEditorState(PLATFORM_STUDIO)).plannerConfig();
  const planned = planInBackground(cfg, PLATFORM_STUDIO.source);
  assert.ok(planned, 'a worker is started with the page catalog\'s source');
  assert.equal(await planned, null, 'the waiting plan is answered null: the caller plans in place');
  assert.equal(planInBackground(cfg, PLATFORM_STUDIO.source), null, 'later plans are planned in place');
  assert.equal(planInBackground(cfg, undefined), null, 'without a source no worker is started');

  const spec = { specVersion: 1, wardrobes: [{ width: 100, height: 200, depth: 60 }] } as const;
  assert.equal(await buildInBackground(spec, createSpecOffer(PLATFORM_STUDIO)), null, 'the waiting build is answered null');
  const built = await buildInBackground(spec, createSpecOffer(PLATFORM_STUDIO));
  assert.ok(built?.ok, 'a later build is built in place');
  assert.deepEqual(started, ['planner-worker.ts', 'spec-worker.ts']);
});
