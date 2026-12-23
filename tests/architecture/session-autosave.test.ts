import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSessionAutosave } from '../../src/saving/application/session-autosave';
import { MemoryProjectRepository } from '../../src/saving/infrastructure/persistence/memory/memory-project-repository';
import { createProject } from '../../src/design/domain/project/project';
import { ProjectConflictError } from '../../src/saving/application/ports/project-repository';
import { BrowserCopyError } from '../../src/saving/application/browser-copy';
import type { SessionDraft } from '../../src/saving/application/session-autosave';
import type { ProjectDocument } from '../../src/design/domain/project/project';
import type { ProjectRepository } from '../../src/saving/application/ports/project-repository';
import { platformStudio } from '../../src/catalogue/domain/studio-context';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test('autosaves serialize concurrent flushes and preserve edits made during a network write', async () => {
  const memory = new MemoryProjectRepository(platformStudio());
  const gate = deferred(); const entered = deferred();
  let requests = 0;
  let active = 0; let maxActive = 0;
  const repository: ProjectRepository = {
    list: () => memory.list(), load: id => memory.load(id), delete: (id, rev) => memory.delete(id, rev),
    async save(document, revision) {
      requests++; active++; maxActive = Math.max(maxActive, active);
      if (requests === 1) { entered.resolve(); await gate.promise; }
      try { return await memory.save(document, revision); } finally { active--; }
    },
  };
  let current = createProject('session', 'First');
  let draft: SessionDraft | undefined;
  const saver = createSessionAutosave({ document: current, expectedRevision: null }, {
    repository, capture: base => ({ ...base, name: current.name }),
    recover: async value => { draft = value; }, discard: () => undefined, status: () => undefined,
  });
  const first = saver.flush(); await entered.promise;
  current = { ...current, name: 'Edited during save' };
  const second = saver.flush(); const third = saver.flush(); gate.resolve();
  await Promise.all([first, second, third]);
  assert.equal(maxActive, 1); assert.equal(requests, 2);
  assert.equal((await memory.load('session'))?.document.name, current.name);
  assert.equal(draft?.document.name, current.name); assert.equal(draft?.expectedRevision, 2);
  assert.equal(saver.revision, 2);
});

test('conflicts keep the local draft and stop writes without borrowing the remote revision', async () => {
  const memory = new MemoryProjectRepository(platformStudio());
  const document = createProject('session', 'Original');
  const initial = await memory.save(document, null);
  await memory.save({ ...document, name: 'Remote' }, 1);
  let draft: SessionDraft | undefined;
  let local = { ...document, name: 'Local' };
  const saver = createSessionAutosave({ document: initial.document, expectedRevision: 1 }, {
    repository: memory, capture: base => ({ ...base, name: local.name }),
    recover: async value => { draft = value; }, discard: () => undefined, status: () => undefined,
  }, true);
  await assert.rejects(saver.flush(), ProjectConflictError);
  local = { ...local, name: 'Still editing after conflict' }; await saver.flush();
  assert.equal(saver.blocked, true); assert.equal(saver.revision, 1);
  assert.equal(draft?.document.name, local.name); assert.equal(draft?.expectedRevision, 1);
  assert.equal((await memory.load('session'))?.document.name, 'Remote');
});

test('a transient failure retries the current document and does not advance its expected revision', async () => {
  const memory = new MemoryProjectRepository(platformStudio()); let fail = true;
  const repository = {
    ...memory, list: () => memory.list(), load: (id: string) => memory.load(id),
    delete: (id: string, revision: number) => memory.delete(id, revision),
    save: async (document: ProjectDocument, revision: number | null) => {
      if (fail) { fail = false; throw new Error('Offline'); }
      return memory.save(document, revision);
    },
  };
  let current = createProject('session', 'Before failure');
  const saver = createSessionAutosave({ document: current, expectedRevision: null }, {
    repository, capture: base => ({ ...base, name: current.name }), recover: async () => undefined, discard: () => undefined, status: () => undefined,
  });
  await assert.rejects(saver.flush(), /Offline/); assert.equal(saver.revision, null);
  current = { ...current, name: 'Edited offline' }; await saver.flush();
  assert.equal(saver.revision, 1); assert.equal((await memory.load('session'))?.document.name, 'Edited offline');
});

test('a design deleted in another tab is not written to the cloud again, and disposal prevents later saves', async () => {
  const repository = new MemoryProjectRepository(platformStudio());
  const document = createProject('session', 'Safe');
  const saver = createSessionAutosave({ document, expectedRevision: null }, {
    repository, capture: base => base, recover: async () => { throw new Error('This design was deleted in another tab.'); },
    discard: () => undefined, status: () => undefined,
  });
  await assert.rejects(saver.flush(), /deleted in another tab/);
  assert.equal(await repository.load('session'), null);
  await saver.dispose(); await saver.flush(); assert.equal(await repository.load('session'), null);
});

test('a full browser does not stop the cloud save, and an older browser copy never outlives it', async () => {
  const repository = new MemoryProjectRepository(platformStudio());
  let current = createProject('session', 'First'), full = false;
  const copies = new Map<string, SessionDraft>();
  const saver = createSessionAutosave({ document: current, expectedRevision: null }, {
    repository, capture: base => ({ ...base, name: current.name }),
    recover: async draft => { if (full) throw new BrowserCopyError('Quota exceeded'); copies.set(draft.document.id, draft); },
    discard: id => { copies.delete(id); }, status: () => undefined,
  });
  await saver.flush();
  assert.equal(copies.get('session')?.expectedRevision, 1);
  full = true; current = { ...current, name: 'Edited with no room left' };
  await saver.flush();
  const stored = await repository.load('session');
  assert.deepEqual([stored?.document.name, stored?.revision], ['Edited with no room left', 2]);
  assert.equal(copies.has('session'), false, 'the older copy would open in place of the newer cloud design');
  assert.equal(saver.holds(stored!.document), true);
});

test('with no room in the browser, a design the cloud does not take keeps its older copy and says it is not saved', async () => {
  const document = createProject('session', 'Offline'), copies = new Map([['session', 'an older copy']]);
  const ports = { capture: (base: ProjectDocument) => base, discard: (id: string) => { copies.delete(id); }, status: () => undefined,
    recover: async () => { throw new BrowserCopyError('Quota exceeded'); } };
  const memory = new MemoryProjectRepository(platformStudio());
  const offline: ProjectRepository = { list: () => memory.list(), load: id => memory.load(id), delete: (id, revision) => memory.delete(id, revision),
    async save() { throw new Error('Offline'); } };
  const saver = createSessionAutosave({ document, expectedRevision: null }, { ...ports, repository: offline });
  await assert.rejects(saver.flush(), /Offline/);
  assert.equal(saver.holds(document), false); assert.equal(copies.has('session'), true);
  const guest = createSessionAutosave({ document, expectedRevision: null }, { ...ports, repository: null });
  await assert.rejects(guest.flush(), /Quota exceeded/);
});

test('guest saves use browser recovery without a cloud repository', async () => {
  const document = createProject('guest', 'Guest design'); let draft: SessionDraft | undefined;
  const saver = createSessionAutosave({ document, expectedRevision: null }, {
    repository: null, capture: base => base, recover: async value => { draft = value; }, discard: () => undefined, status: () => undefined,
  });
  await saver.flush(); assert.deepEqual(draft, { document, expectedRevision: null }); assert.equal(saver.revision, null);
});
