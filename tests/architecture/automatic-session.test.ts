import { PLATFORM_SOURCE, pageCatalogOf } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProjectConflictError } from '../../src/saving/application/ports/project-repository';
import { connectSessions } from '../../src/app/session-platform';
import { MemoryProjectRepository } from '../../src/saving/infrastructure/persistence/memory/memory-project-repository';
import { createBrowserDrafts } from '../../src/saving/infrastructure/persistence/browser-drafts';
import { createProject } from '../../src/design/domain/project/project';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { bindShareMenu } from '../../src/editor/presentation/bindings/share.js';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { STUDIO_CLOSED_MESSAGE, SupabaseProjectRepository } from '../../src/saving/infrastructure/supabase/project-repository';
import { designSessionsTable } from './design-sessions-table';

const PLATFORM_PAGE = pageCatalogOf(PLATFORM_SOURCE);
const platformPort = studioContext(platformCatalog());

test('existing sessions save immediately, Share includes their ID, and reload reuses them', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    setInterval: () => 0, addEventListener: () => undefined, removeEventListener: () => undefined,
  } });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('https://wardrobe.test/') });
  const memory = new MemoryProjectRepository(platformStudio()); let published = '';
  const repository = {
    save: memory.save.bind(memory), load: memory.load.bind(memory), list: memory.list.bind(memory), delete: memory.delete.bind(memory),
    async visibility(id: string, revision: number, value: string) {
      published = value; const stored = await memory.load(id);
      return memory.save(stored!.document, revision);
    },
  };
  const data = new Map<string, string>();
  const disk: Storage = {
    get length() { return data.size; }, clear: () => data.clear(), key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: key => { data.delete(key); },
  };
  const drafts = createBrowserDrafts(platformStudio(), disk, 'anonymous-owner');
  const model = createEditorModel(platformPort);
  const editor = { snapshot: model.snapshot, scene: () => model.scene, notify: () => undefined };
  let connection: ReturnType<typeof connectSessions> | undefined;
  try {
    connection = connectSessions({ page: PLATFORM_PAGE, repository, drafts, client: null,
      draft: { document: createProject('landing-session', 'Wardrobe design'), expectedRevision: null }, saved: false } as never, editor as never);
    await connection.ready;
    assert.equal((await memory.list()).length, 1);
    assert.equal((await memory.load('landing-session'))?.document.wardrobes.length, 1);
    assert.equal(published, '', 'landing remains private');
    const link = new URL(await connection.share());
    assert.equal(link.searchParams.get('session'), 'landing-session'); assert.equal(link.hash, '');
    assert.equal(published, 'public');
    connection.dispose();
    connection = connectSessions({ page: PLATFORM_PAGE, repository, drafts, client: null, draft: drafts.read()!, saved: true } as never, editor as never);
    await connection.ready;
    assert.equal((await memory.list()).length, 1, 'reload must not create another design session');
    assert.equal((await memory.load('landing-session'))?.revision, 2);
  } finally {
    connection?.dispose();
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else Reflect.deleteProperty(globalThis, 'window');
    if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation); else Reflect.deleteProperty(globalThis, 'location');
  }
});

test('the existing menu publishes only when Share is clicked, and copies the returned session link', async () => {
  const item = { hidden: true };
  const attrs = new Map<string, string>();
  const menu = { getAttribute: (key: string) => attrs.get(key) ?? null,
    setAttribute: (key: string, value: string) => attrs.set(key, value), removeAttribute: (key: string) => attrs.delete(key),
    classList: { add() {}, remove() {} } };
  const listeners = new Map<unknown, () => Promise<void>>(); let copies = ''; let publications = 0;
  bindShareMenu({
    dom: { $: (id: string) => id === '#share-menu' ? item : menu,
      navigator: { clipboard: { writeText: async (url: string) => { copies = url; } } },
      history: {}, matchMedia: () => ({ matches: false }) },
    shell: { closeDD: () => undefined, toast: () => undefined }, model: { scene: createEditorModel(platformPort).scene },
    lifetime: { listen: (target: unknown, _event: string, callback: () => Promise<void>) => { listeners.set(target, callback); } },
    shareLink: async () => { publications++; return 'https://wardrobe.test/?session=current-session'; },
  } as never);
  assert.equal(item.hidden, false); assert.equal(publications, 0); assert.equal(listeners.has(menu), false);
  await listeners.get(item)!();
  assert.equal(publications, 1); assert.equal(new URL(copies).searchParams.get('session'), 'current-session');
});

test('background save failures stay silent, retain the draft and retry on the next tick', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let tick = () => {}; let unavailable = true; let attempts = 0; let recovered = 0;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    setInterval: (callback: () => void) => { tick = callback; return 0; },
    addEventListener: () => undefined, removeEventListener: () => undefined,
  } });
  const memory = new MemoryProjectRepository(platformStudio()), model = createEditorModel(platformPort);
  const repository = { async save(document: Parameters<typeof memory.save>[0], revision: number | null) {
    attempts++;
    if (unavailable) throw new Error('Network unavailable');
    return memory.save(document, revision);
  } };
  let connection: ReturnType<typeof connectSessions> | undefined;
  try {
    connection = connectSessions({ page: PLATFORM_PAGE, repository, drafts: { write: async () => { recovered++; } },
      draft: { document: createProject('quiet-retry', 'Wardrobe design'), expectedRevision: null }, saved: false } as never,
    { snapshot: model.snapshot, scene: () => model.scene, notify: () => assert.fail('Background saving must not show a notification') } as never);
    await connection.ready;
    assert.equal(attempts, 1); assert.ok(recovered > 0, 'browser recovery precedes the failed request');
    unavailable = false; tick();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(attempts, 2);
    assert.equal((await memory.load('quiet-retry'))?.revision, 1, 'the retry still saves the design');
  } finally {
    connection?.dispose();
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('closing waits for an in-flight save and stops all captures before another editor can mount', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let tick = () => {};
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    setInterval: (callback: () => void) => { tick = callback; return 0; }, clearInterval: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
  } });
  let release!: () => void, entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const saving = new Promise<void>(resolve => { entered = resolve; });
  const memory = new MemoryProjectRepository(platformStudio()), model = createEditorModel(platformPort);
  let writes = 0, captures = 0, closed = false;
  const recovered: unknown[] = [];
  const repository = {
    async save(document: Parameters<typeof memory.save>[0], revision: number | null) {
      writes++; if (writes === 1) { entered(); await gate; }
      return memory.save(document, revision);
    }, load: memory.load.bind(memory),
  };
  let connection: ReturnType<typeof connectSessions> | undefined;
  try {
    connection = connectSessions({ page: PLATFORM_PAGE, repository, drafts: { write: async (draft: unknown) => { recovered.push(draft); } },
      draft: { document: createProject('outgoing', 'Original'), expectedRevision: null }, saved: false } as never,
    { snapshot: () => { captures++; return model.snapshot(); }, scene: () => model.scene } as never);
    await saving;
    const closing = connection.close().then(result => { closed = true; return result; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(closed, false);
    release(); const result = await closing;
    assert.equal(result.draft.document.id, 'outgoing'); assert.equal(result.saved, true);
    const afterClose = captures;
    tick(); await new Promise(resolve => setImmediate(resolve));
    assert.equal(captures, afterClose, 'a timer cannot capture the next editor after closing');
    assert.equal((await memory.load('outgoing'))?.document.wardrobes.length, 1);
    assert.ok(recovered.length); assert.equal(writes, 1);
  } finally {
    release(); await connection?.dispose();
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('closing retains local recovery on a cloud failure, but refuses navigation when browser recovery fails', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  } });
  let quota = false; const recovered: unknown[] = [];
  let connection: ReturnType<typeof connectSessions> | undefined;
  try {
    const model = createEditorModel(platformPort);
    const platform = { page: PLATFORM_PAGE, repository: { async save() { throw new Error('Cloud offline'); } },
      drafts: { write: async (draft: unknown) => { if (quota) throw new Error('Quota exceeded'); recovered.push(draft); } },
      draft: { document: createProject('local', 'Local design'), expectedRevision: null }, saved: false };
    connection = connectSessions(platform as never, { snapshot: model.snapshot, scene: () => model.scene } as never);
    await connection.ready; quota = true;
    await assert.rejects(connection.close(), /Quota exceeded/);
    quota = false; const result = await connection.close();
    assert.equal(result.saved, false); assert.equal(result.draft.document.id, 'local'); assert.ok(recovered.length);
  } finally {
    await connection?.dispose();
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else Reflect.deleteProperty(globalThis, 'window');
  }
});

for (const action of ['none', 'edit', 'unload-edit', 'share', 'drawing-pass'] as const) {
  test(`fresh landing defers all storage until meaningful action: ${action}`, async () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
    let tick = () => {};
    const listeners = new Map<string, (event: unknown) => void>();
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {
      setInterval: (callback: () => void) => { tick = callback; return 0; }, clearInterval: () => {},
      addEventListener: (event: string, callback: (event: unknown) => void) => listeners.set(event, callback),
      removeEventListener: () => {},
    } });
    Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('https://wardrobe.test/') });
    const memory = new MemoryProjectRepository(platformStudio());
    const data = new Map<string, string>();
    const disk: Storage = {
      get length() { return data.size; }, clear: () => data.clear(), key: index => [...data.keys()][index] ?? null,
      getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: key => { data.delete(key); },
    };
    const drafts = createBrowserDrafts(platformStudio(), disk, 'visitor');
    const model = createEditorModel(platformPort);
    const repository = { save: memory.save.bind(memory), load: memory.load.bind(memory),
      async visibility(id: string, revision: number) { return memory.save((await memory.load(id))!.document, revision); },
    };
    let connection: ReturnType<typeof connectSessions> | undefined;
    try {
      connection = connectSessions({ page: PLATFORM_PAGE, repository, drafts, client: null, deferCreation: true,
        draft: { document: createProject('fresh', 'Untitled design'), expectedRevision: null }, saved: false } as never,
        { snapshot: model.snapshot, scene: () => model.scene } as never);
      await connection.ready;
      tick(); await new Promise(resolve => setImmediate(resolve));
      assert.equal(await connection.save(), true, 'account navigation does not force an untouched design to save');
      listeners.get('beforeunload')!({ preventDefault() {} });
      assert.equal(data.size, 0, 'no draft, active pointer, or other temporary design data');
      assert.equal((await memory.list()).length, 0);
      assert.equal(connection.persisted, false);
      if (action === 'edit' || action === 'unload-edit') {
        model.scene.wardrobes[0]!.state.w += 10;
        if (action === 'unload-edit') {
          listeners.get('beforeunload')!({ preventDefault() {} });
          assert.ok(drafts.read('fresh'), 'last-moment edits survive unloading before the timer');
        } else {
          tick(); await new Promise(resolve => setImmediate(resolve));
          assert.equal((await memory.list()).length, 1);
          assert.ok(drafts.read('fresh'));
          assert.equal(connection.persisted, true);
        }
      } else if (action === 'share') {
        assert.equal(new URL(await connection.share()).searchParams.get('session'), 'fresh');
        assert.equal((await memory.list()).length, 1);
      } else if (action === 'drawing-pass') {
        assert.equal(await connection.keep(), true);
        assert.equal(drafts.read()?.document.id, connection.id);
        assert.ok(await memory.load(connection.id), 'the pass can be tied to a saved design before any edits');
      }
      await connection.close();
      if (action === 'none') {
        assert.equal(data.size, 0, 'leaving for the library must not persist an untouched design');
        assert.equal((await memory.list()).length, 0);
      } else {
        assert.equal((await memory.list()).length, 1);
        assert.ok(drafts.read());
      }
    } finally {
      await connection?.dispose();
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else Reflect.deleteProperty(globalThis, 'window');
      if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation); else Reflect.deleteProperty(globalThis, 'location');
    }
  });
}

test('a design is saved with the installed business, its document as furnidraw saves it, and a closed studio says so', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    setInterval: () => 0, addEventListener: () => undefined, removeEventListener: () => undefined,
  } });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('https://joinery.studio.test/') });
  const table = designSessionsTable(['furnidraw', 'joinery']);
  const memoryDisk = (): Storage => {
    const data = new Map<string, string>();
    return { get length() { return data.size; }, clear: () => data.clear(), key: index => [...data.keys()][index] ?? null,
      getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: key => { data.delete(key); } };
  };
  const model = createEditorModel(platformPort);
  const editor = { snapshot: model.snapshot, scene: () => model.scene, notify: () => undefined };
  const connections: ReturnType<typeof connectSessions>[] = [];
  async function saveUnder(business: string, id: string, into = table) {
    const repository = new SupabaseProjectRepository(platformStudio(), into.client, 'owner', business);
    const connection = connectSessions({ page: PLATFORM_PAGE, repository, drafts: createBrowserDrafts(platformStudio(), memoryDisk(), 'owner'),
      client: null, draft: { document: createProject(id, 'Wardrobe design'), expectedRevision: null }, saved: false } as never, editor as never);
    connections.push(connection);
    await connection.ready;
    return connection;
  }
  try {
    const joinery = await saveUnder('joinery', 'joinery-design');
    // D3: business_id is a column, never part of the document: the same design saves the same bytes on the public app.
    const publicTable = designSessionsTable();
    const joineryTable = designSessionsTable(['joinery']);
    await saveUnder('joinery', 'same-design', joineryTable);
    await saveUnder('furnidraw', 'same-design', publicTable);
    const insertOf = (requests: typeof table.requests) => requests.find(request => request.method === 'POST')!.body as Record<string, unknown>;
    assert.equal(insertOf(table.requests).business_id, 'joinery');
    assert.equal(insertOf(publicTable.requests).business_id, 'furnidraw');
    assert.equal(insertOf(joineryTable.requests).business_id, 'joinery');
    assert.equal(JSON.stringify(insertOf(joineryTable.requests).document), JSON.stringify(insertOf(publicTable.requests).document));
    assert.equal(table.rows.find(row => row.id === 'joinery-design')?.business_id, 'joinery');
    // Sharing publishes it under its own business.
    const link = new URL(await joinery.share());
    assert.equal(link.searchParams.get('session'), 'joinery-design');
    const publish = table.requests.filter(request => request.method === 'PATCH').at(-1)!;
    assert.equal(publish.params.get('business_id'), 'eq.joinery');
    assert.equal(table.rows.find(row => row.id === 'joinery-design')?.visibility, 'public');
    // A suspended or unknown business: the trigger refuses the insert, and the save error says why.
    const closed = new SupabaseProjectRepository(platformStudio(), table.client, 'owner', 'closed');
    await assert.rejects(closed.save(createProject('closed-design', 'Closed'), null), new RegExp(STUDIO_CLOSED_MESSAGE));
  } finally {
    for (const connection of connections) connection.dispose();
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else Reflect.deleteProperty(globalThis, 'window');
    if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation); else Reflect.deleteProperty(globalThis, 'location');
  }
});

test('an untouched design is kept before the page is left: in this browser while the cloud is away, and said when neither takes it', async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    setInterval: () => 0, addEventListener: () => undefined, removeEventListener: () => undefined,
  } });
  t.after(() => { if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else Reflect.deleteProperty(globalThis, 'window'); });
  const away = { save: () => Promise.reject(new Error('offline')), load: () => Promise.reject(new Error('offline')) };
  const removed = { save: () => Promise.reject(new ProjectConflictError()), load: () => Promise.resolve(null) };
  for (const repository of [null, away, removed]) for (const full of [false, true]) {
    const data = new Map<string, string>();
    const disk: Storage = {
      get length() { return data.size; }, clear: () => data.clear(), key: index => [...data.keys()][index] ?? null, getItem: key => data.get(key) ?? null,
      setItem: (key, value) => { if (full) throw new DOMException('Full', 'QuotaExceededError'); data.set(key, value); }, removeItem: key => { data.delete(key); },
    };
    const drafts = createBrowserDrafts(platformStudio(), disk, 'visitor'), model = createEditorModel(platformPort), started: string[] = [];
    const connection = connectSessions({ page: PLATFORM_PAGE, repository, drafts, client: null, deferCreation: true,
      draft: { document: createProject('from-a-link', 'Untitled design'), expectedRevision: null }, saved: false } as never,
      { snapshot: model.snapshot, scene: () => model.scene } as never, undefined, id => started.push(id));
    await connection.ready;
    assert.equal(data.size, 0);
    const gone = repository === removed;
    assert.equal(await connection.keep(), !full && !gone, `${gone ? 'removed elsewhere' : repository ? 'cloud away' : 'no cloud'}, ${full ? 'no room' : 'room'}`);
    assert.deepEqual(started, ['from-a-link'], 'it has an address from now on');
    if (!full && !gone) assert.equal(drafts.read()?.document.wardrobes.length, 1, 'and opens next time');
    await connection.dispose();
  }
});
