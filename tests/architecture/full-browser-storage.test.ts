import { PLATFORM_SOURCE, PLATFORM_STUDIO, pageCatalogOf } from '../helpers/platform-catalog';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { connectSessions } from '../../src/app/session-platform';
import { BrowserCopyError } from '../../src/saving/application/browser-copy';
import { createDesignCollection } from '../../src/saving/application/design-collection';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { createProject } from '../../src/design/domain/project/project';
import { createBrowserDrafts } from '../../src/saving/infrastructure/persistence/browser-drafts';
import { MemoryProjectRepository } from '../../src/saving/infrastructure/persistence/memory/memory-project-repository';

// What someone meets whose browser storage is full (localStorage holds about 5 MB): the cloud takes every save, the
// browser keeps no older copy that could come back over it, and only work that neither holds is worth a warning.

const PAGE = pageCatalogOf(PLATFORM_SOURCE);
const platformPort = studioContext(platformCatalog());

/** A browser's storage: it refuses what does not fit, keeping what it had. `fill` leaves room for `free` characters. */
function limitedStorage() {
  const data = new Map<string, string>();
  let limit = Infinity;
  const used = () => [...data].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  const storage: Storage = {
    get length() { return data.size; }, clear: () => data.clear(), key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null, removeItem: key => { data.delete(key); },
    setItem: (key, value) => {
      const before = data.get(key);
      if (used() - (before === undefined ? 0 : key.length + before.length) + key.length + value.length > limit) {
        throw new DOMException('Setting the value exceeded the quota.', 'QuotaExceededError');
      }
      data.set(key, value);
    },
  };
  return { storage, fill(free = 0) { limit = used() + free; } };
}

/** The page around the sessions: its timer and its events are the test's to fire. */
function page(t: TestContext, close: () => void) {
  const listeners = new Map<string, (event: unknown) => void>();
  const kept = (['window', 'location'] as const).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    setInterval: () => 0, clearInterval: () => undefined, removeEventListener: () => undefined,
    addEventListener: (event: string, callback: (event: unknown) => void) => { listeners.set(event, callback); },
  } });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('https://wardrobe.test/') });
  t.after(() => {
    close();
    for (const [name, value] of kept) if (value) Object.defineProperty(globalThis, name, value); else Reflect.deleteProperty(globalThis, name);
  });
  /** Whether leaving the page now asks the person first. */
  return { leavingAsks() { let asked = false; listeners.get('beforeunload')!({ preventDefault() { asked = true; } }); return asked; } };
}

function studio(t: TestContext) {
  const connections: ReturnType<typeof connectSessions>[] = [];
  const { leavingAsks } = page(t, () => connections.forEach(connection => { void connection.dispose(); })), { storage, fill } = limitedStorage();
  const memory = new MemoryProjectRepository(platformStudio()), model = createEditorModel(platformPort);
  const cloud = { offline: false };
  const repository = {
    list: memory.list.bind(memory), load: memory.load.bind(memory), delete: memory.delete.bind(memory),
    async save(...args: Parameters<typeof memory.save>) {
      if (cloud.offline) throw new Error('Offline');
      return memory.save(...args);
    },
    async visibility(id: string, revision: number) { return memory.save((await memory.load(id))!.document, revision); },
  };
  const drafts = createBrowserDrafts(platformStudio(), storage, 'owner');
  const open = (id: string, extra: object = {}, recovered?: (id: string) => void) => {
    const connection = connectSessions({ page: PAGE, repository, drafts, client: null, saved: false,
      draft: { document: createProject(id, 'Bedroom'), expectedRevision: null }, ...extra } as never,
    { snapshot: model.snapshot, scene: () => model.scene } as never, recovered);
    connections.push(connection);
    return connection;
  };
  const edit = (name: string) => { model.scene.wardrobes[0]!.name = name; };
  const inCloud = async (id: string) => (await memory.load(id))?.document.wardrobes[0]?.name;
  return { leavingAsks, fill, memory, repository, drafts, cloud, open, edit, inCloud };
}

test('an edit made when the browser is full still reaches the cloud, and leaving then asks nothing', async t => {
  const { open, fill, edit, inCloud, drafts, leavingAsks } = studio(t);
  const connection = open('bedroom');
  await connection.ready;
  assert.equal(drafts.read('bedroom')?.expectedRevision, 1);
  fill(); edit('A longer name than the browser has room for');
  assert.equal(leavingAsks(), true, 'nothing holds the edit yet');
  assert.equal(await connection.save(), true);
  assert.equal(await inCloud('bedroom'), 'A longer name than the browser has room for');
  assert.equal(drafts.read('bedroom'), null, 'the copy from before the edit is gone: it would open in its place');
  assert.equal(drafts.deleted('bedroom'), false);
  fill(); // Another tab takes the room the older copy left.
  assert.equal(leavingAsks(), false, 'the cloud has the design');
});

test('a new design is saved, shared and closed with no room at all in the browser', async t => {
  const { open, fill, edit, inCloud, drafts } = studio(t);
  fill();
  const connection = open('fresh', { deferCreation: true });
  await connection.ready;
  edit('First edit');
  assert.equal(await connection.save(), true);
  assert.equal(await inCloud('fresh'), 'First edit');
  assert.equal(new URL(await connection.share()).searchParams.get('session'), 'fresh');
  edit('Last edit');
  const closed = await connection.close();
  assert.deepEqual([closed.saved, await inCloud('fresh')], [true, 'Last edit']);
  assert.equal(drafts.read('fresh'), null);
});

test('with no room in the browser and no connection, the design cannot be closed and leaving asks', async t => {
  const { open, fill, edit, cloud, drafts, leavingAsks, inCloud } = studio(t);
  const connection = open('bedroom');
  await connection.ready;
  fill(); cloud.offline = true; edit('A longer name than the browser has room for');
  assert.equal(await connection.save(), false);
  await assert.rejects(connection.close(), BrowserCopyError);
  assert.equal(leavingAsks(), true);
  assert.equal(drafts.read('bedroom')?.expectedRevision, 1, 'the older copy is the best the browser has');
  cloud.offline = false;
  assert.equal((await connection.close()).saved, true);
  assert.equal(await inCloud('bedroom'), 'A longer name than the browser has room for');
});

test('another tab\'s newer design is kept, and this one goes to the cloud as a recovered copy with no room in the browser', async t => {
  const { open, fill, edit, memory, inCloud } = studio(t);
  const recovered: string[] = [];
  const connection = open('bedroom', {}, id => { recovered.push(id); });
  await connection.ready;
  await memory.save({ ...(await memory.load('bedroom'))!.document, name: 'Other tab' }, 1);
  fill(); edit('A longer name than the browser has room for');
  assert.equal(await connection.save(), true);
  assert.deepEqual(recovered, [connection.id]);
  assert.equal((await memory.load('bedroom'))?.document.name, 'Other tab');
  assert.equal(await inCloud(connection.id), 'A longer name than the browser has room for');
});

test('designs are created, renamed and opened with no room in the browser', async t => {
  const { fill, memory, repository, drafts, cloud } = studio(t);
  let made = 0;
  const collection = createDesignCollection(PLATFORM_STUDIO, repository, drafts, () => `new-${++made}`);
  // The browser holds an edit from before another device saved the design again: it is recovered once, as a copy.
  const first = await memory.save(createProject('one', 'Bedroom'), null);
  await drafts.write({ document: { ...first.document, name: 'Edited here' }, expectedRevision: 1 });
  await memory.save({ ...first.document, name: 'Edited on another device, with a much longer name' }, 1);
  fill();
  const opened = await collection.open('one');
  assert.deepEqual([opened.draft.document.name, opened.saved], ['Edited on another device, with a much longer name', true]);
  await collection.open('one');
  assert.deepEqual((await memory.list()).map(row => row.name).sort(),
    ['Edited here · Recovered copy', 'Edited on another device, with a much longer name'], 'opening it again recovers nothing more');
  fill();
  const created = await collection.create('Hallway');
  await collection.rename(created.draft.document.id, 'Hallway final');
  assert.equal((await memory.load(created.draft.document.id))?.document.name, 'Hallway final');
  cloud.offline = true;
  await assert.rejects(collection.create('Kitchen'), BrowserCopyError, 'a design that nothing holds is not opened');
});
