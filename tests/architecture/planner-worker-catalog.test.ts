import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { planInBackground } from '../../src/presentation/editor/planner-worker-client';
import { completeProfile } from '../helpers/complete-profile';
import { PLATFORM_PORT } from '../helpers/platform-catalog';

test('the planner worker resolves its catalog from the page\'s source before accepting a job', async t => {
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
  const cfg = createWardrobeGeometry(() => createEditorState(PLATFORM_PORT), PLATFORM_KNOWN).plannerConfig();
  const send = (data: unknown) => globals.onmessage({ data });
  // No source yet: the worker has no catalog and plans nothing.
  send({ id: 1, cfg });
  assert.deepEqual(replies, [{ id: 1, result: null }]);

  const catalog = { business: 'planner-shop', profile: completeProfile() };
  send({ catalog });
  send({ id: 2, cfg });
  assert.ok(Array.isArray((replies[1] as { result: unknown }).result));

  // The page's side: the worker is started with the source the page's catalog was resolved from.
  const messages: unknown[] = [];
  class FakeWorker {
    onmessage?: (event: { data: unknown }) => void;
    postMessage(data: unknown) {
      messages.push(data);
      if (messages.length === 2) this.onmessage?.({ data: { id: 1, result: [] } });
    }
    terminate() {}
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: FakeWorker });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Worker', original);
    else Reflect.deleteProperty(globalThis, 'Worker');
  });
  assert.deepEqual(await planInBackground(cfg, catalog), []);
  assert.deepEqual(messages, [{ catalog }, { id: 1, cfg }]);
});
