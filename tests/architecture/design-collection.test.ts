import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCollection, DesignUnavailableError, type OpenDesign } from '../../src/saving/application/design-collection';
import { createBrowserDrafts } from '../../src/saving/infrastructure/persistence/browser-drafts';
import { MemoryProjectRepository } from '../../src/saving/infrastructure/persistence/memory/memory-project-repository';
import { UNREADABLE_COPY } from '../../src/saving/application/browser-copy';
import { createProject } from '../../src/design/domain/project/project';
import { ProjectConflictError } from '../../src/saving/application/ports/project-repository';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import { SupabaseProjectRepository } from '../../src/saving/infrastructure/supabase/project-repository';
import { designSessionsTable } from './design-sessions-table';

function setup() {
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() { return data.size; }, key: i => [...data.keys()][i] ?? null,
    getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); },
    removeItem: key => { data.delete(key); }, clear: () => data.clear(),
  };
  const drafts = createBrowserDrafts(platformStudio(), storage, 'owner');
  const repository = new MemoryProjectRepository(platformStudio());
  let counter = 0;
  const create = (remote = true) => createDesignCollection(PLATFORM_STUDIO, remote ? repository : null, drafts, () => `new-${++counter}`);
  return { drafts, repository, create, storage };
}

test('a design whose copy here cannot be read opens as the cloud has it, and says so; it is renamed and copied all the same', async () => {
  const { repository, storage } = setup(), key = 'wardrobe:draft:owner:one';
  const visit = () => createDesignCollection(PLATFORM_STUDIO, repository, createBrowserDrafts(platformStudio(), storage, 'owner'), () => 'copy');
  const document = createProject('one', 'Bedroom'), told = async (deed: Promise<OpenDesign>) => { const { draft, warning } = await deed; return [draft.document.name, warning]; };
  await repository.save(document, null);
  storage.setItem(key, 'cut sho');
  // Looked at, it stays where a newer version of the app finds it, and the next visit is told as well.
  for (let i = 0; i < 2; i++) assert.deepEqual(await visit().open('one'), { draft: { document, expectedRevision: 1 }, saved: true, warning: UNREADABLE_COPY });
  assert.deepEqual(await told(visit().duplicate('one')), ['Bedroom · Copy', UNREADABLE_COPY]);
  assert.equal(storage.getItem(key), 'cut sho');
  assert.deepEqual(await told(visit().rename('one', 'Hall')), ['Hall', UNREADABLE_COPY]);
  assert.deepEqual(await told(visit().open('one')), ['Hall', undefined]);
  assert.ok(Array.from({ length: storage.length }, (_, i) => storage.getItem(storage.key(i)!)).includes('cut sho'), 'it is still stored');
});

test('collection creates, renames, duplicates and deletes without moving the active draft pointer', async () => {
  const { create, drafts, repository } = setup(), collection = create();
  const first = await collection.create('  Bedroom  '); drafts.activate(first.draft.document.id);
  const other = await collection.create('Hallway');
  await collection.rename(other.draft.document.id, 'Hallway final');
  const copy = await collection.duplicate(first.draft.document.id);
  assert.notEqual(copy.draft.document.id, first.draft.document.id);
  assert.equal(copy.draft.document.name, 'Bedroom · Copy');
  assert.equal(drafts.read()?.document.id, first.draft.document.id);
  const rows = (await collection.list()).items;
  assert.equal(rows.length, 3);
  const renamed = rows.find(row => row.id === other.draft.document.id)!;
  await collection.remove(renamed.id, renamed.revision);
  assert.equal(await repository.load(renamed.id), null);
  assert.equal(drafts.read(renamed.id), null);
  assert.ok(drafts.deleted(renamed.id));
  assert.equal((await collection.list()).items.length, 2);
  await assert.rejects(collection.open(renamed.id), DesignUnavailableError);
});

test('offline work remains editable and lists deduplicate a newer local name against its cloud revision', async () => {
  const { create, drafts, repository } = setup();
  const stored = await repository.save(createProject('one', 'Cloud name'), null);
  await drafts.write({ document: { ...stored.document, name: 'Edited offline' }, expectedRevision: 1 });
  const live = create(), offline = create(false);
  assert.equal((await live.list()).items.length, 1);
  assert.equal((await live.list()).items[0]?.name, 'Edited offline');
  assert.equal((await offline.open('one')).draft.document.name, 'Edited offline');
  assert.equal((await live.open('one')).saved, false);
  const renamed = await offline.rename('one', 'Offline final');
  assert.equal(renamed.saved, false);
  assert.equal((await repository.load('one'))?.document.name, 'Cloud name');
});

test('a newer remote revision keeps the local snapshot as a separate recovered copy', async () => {
  const { create, drafts, repository } = setup();
  const original = await repository.save(createProject('one', 'Original'), null);
  await drafts.write({ document: { ...original.document, name: 'Local change' }, expectedRevision: 1 });
  await repository.save({ ...original.document, name: 'Other tab change' }, 1);
  const collection = create();
  const opened = await collection.open('one');
  assert.equal(opened.draft.document.name, 'Other tab change');
  assert.equal(opened.draft.expectedRevision, 2);
  const rows = (await collection.list()).items;
  assert.equal(rows.length, 2);
  assert.ok(rows.some(row => row.name === 'Local change · Recovered copy'));
  await collection.open('one');
  assert.equal((await collection.list()).items.length, 2, 'reopening does not create another recovered copy');
});

test('deletion requires the revision shown in the list and retains local data on a conflict', async () => {
  const { create, drafts, repository } = setup(), collection = create();
  const first = await collection.create('Bedroom');
  await repository.save({ ...first.draft.document, name: 'New work in another tab' }, 1);
  await assert.rejects(collection.remove(first.draft.document.id, 1), ProjectConflictError);
  assert.ok(drafts.read(first.draft.document.id));
  assert.equal(drafts.deleted(first.draft.document.id), false);
});

test('a tombstone blocks writes from another tab and clears the active pointer and thumbnail', async () => {
  const { drafts, storage } = setup();
  const otherTab = createBrowserDrafts(platformStudio(), storage, 'owner');
  const draft = { document: createProject('one', 'Bedroom'), expectedRevision: 1 };
  await drafts.write(draft); drafts.preview('one', 'data:image/jpeg;base64,example');
  drafts.remove('one');
  assert.equal(drafts.read(), null); assert.equal(otherTab.read('one'), null);
  assert.equal(otherTab.preview('one'), null);
  assert.throws(() => otherTab.write(draft), /deleted/);
  assert.deepEqual(otherTab.list(), []);
});

test('a failed cloud delete does not hide the design or remove its browser recovery', async () => {
  const { drafts, repository } = setup();
  const saved = await repository.save(createProject('one', 'Bedroom'), null);
  await drafts.write({ document: saved.document, expectedRevision: 1 });
  const collection = createDesignCollection(PLATFORM_STUDIO, {
    list: repository.list.bind(repository), load: repository.load.bind(repository), save: repository.save.bind(repository),
    async delete() { throw new Error('Offline'); },
  }, drafts, () => 'new');
  await assert.rejects(collection.remove('one', 1), /Offline/);
  assert.ok(drafts.read('one')); assert.equal(drafts.deleted('one'), false);
});

test('a business\'s library and restore list only its own designs; furnidraw\'s lists the designs it listed before', async () => {
  const table = designSessionsTable(['furnidraw', 'joinery']);
  // A design saved before B38 (no business named) is furnidraw's, as B37's default makes it.
  table.rows.push({ id: 'older', owner_id: 'owner', business_id: 'furnidraw', document: createProject('older', 'Older'),
    name: 'Older', revision: 1, updated_at: '2026-12-01T09:00:00.000Z', deleted_at: null, visibility: 'private' });
  const furnidraw = new SupabaseProjectRepository(platformStudio(), table.client, 'owner', 'furnidraw');
  const joinery = new SupabaseProjectRepository(platformStudio(), table.client, 'owner', 'joinery');
  await furnidraw.save(createProject('public-app', 'On furnidraw.com'), null);
  await joinery.save(createProject('studio', 'In the joinery studio'), null);
  assert.deepEqual(table.rows.map(row => [row.id, row.business_id]),
    [['older', 'furnidraw'], ['public-app', 'furnidraw'], ['studio', 'joinery']]);
  // Each business is its own origin, so its own browser drafts (decision 3).
  const library = (repository: SupabaseProjectRepository) => createDesignCollection(platformStudio(), repository, setup().drafts, () => 'new');
  assert.deepEqual((await library(furnidraw).list()).items.map(row => row.id), ['public-app', 'older']);
  assert.deepEqual((await library(joinery).list()).items.map(row => row.id), ['studio']);
  // The restore opens the newest of this business's designs (session-bootstrap.ts), not the newest overall.
  await joinery.save(createProject('studio-2', 'Newer studio design'), null);
  assert.equal((await furnidraw.list())[0]?.id, 'public-app');
  assert.equal((await joinery.list())[0]?.id, 'studio-2');
  // Another business's design does not load, change, publish or delete here.
  assert.equal(await furnidraw.load('studio'), null);
  await assert.rejects(furnidraw.save(createProject('studio', 'Taken over'), 1), ProjectConflictError);
  await assert.rejects(furnidraw.visibility('studio', 1, 'public'), ProjectConflictError);
  await assert.rejects(furnidraw.delete('studio', 1), ProjectConflictError);
  assert.equal(table.rows.find(row => row.id === 'studio')?.visibility, 'private');
  assert.ok(table.requests.filter(request => request.method !== 'POST')
    .every(request => request.params.getAll('business_id').length === 1), 'every read and change names the business');
});
