import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserDrafts } from '../../src/saving/infrastructure/persistence/browser-drafts';
import { BrowserCopyError } from '../../src/saving/application/browser-copy';
import { createProject } from '../../src/design/domain/project/project';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { addCeiling } from '../../src/room/domain/studio-ceiling';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

function storage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; }, clear: () => data.clear(),
    getItem: key => data.get(key) ?? null,
    key: index => [...data.keys()][index] ?? null,
    removeItem: key => { data.delete(key); },
    setItem: (key, value) => { data.set(key, value); },
  };
}

const textsOf = (disk: Storage) => Array.from({ length: disk.length }, (_, i) => disk.getItem(disk.key(i)!)!);

test('recovery drafts and active session pointers remain isolated between accounts and guests', async () => {
  const disk = storage();
  const owner = createBrowserDrafts(platformStudio(), disk, 'owner'); const other = createBrowserDrafts(platformStudio(), disk, 'other');
  const guest = createBrowserDrafts(platformStudio(), disk, 'guest');
  const document = createProject('one', 'Private design');
  await owner.write({ document, expectedRevision: 7 });
  assert.deepEqual(owner.read(), { document, expectedRevision: 7 });
  assert.equal(other.read('one'), null); assert.equal(guest.read(), null);
  await owner.write({ document: createProject('two', 'Second design'), expectedRevision: null });
  assert.equal(owner.list().length, 2); assert.equal(owner.read()?.document.id, 'two');
  assert.equal(owner.read('one')?.expectedRevision, 7);
});

test('unreadable future-version drafts stay on disk rather than being reset', () => {
  const disk = storage(); const raw = JSON.stringify({ document: { ...createProject('future', 'Future'), schemaVersion: 99 }, expectedRevision: 1 });
  disk.setItem('wardrobe:draft:owner:future', raw); disk.setItem('wardrobe:active:owner', 'future');
  const drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
  assert.deepEqual([drafts.read(), drafts.unreadable(), drafts.list()], [null, true, []]);
  assert.equal(disk.getItem('wardrobe:draft:owner:future'), raw);
});

test('a design saved over a copy that cannot be read leaves that copy stored, each time, in a full browser too', async () => {
  const disk = storage(), key = 'wardrobe:draft:owner:one', draft = { document: createProject('one', 'Design'), expectedRevision: null };
  const stored = () => textsOf(disk);
  for (const text of ['cut sho', 'cut shor']) {
    disk.setItem(key, text);
    const drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
    await drafts.write(draft); await drafts.write(draft);
    assert.deepEqual([drafts.read()?.document.id, drafts.unreadable()], ['one', false]);
  }
  // Written by another tab, on a newer version of the app, since this one read the design.
  const drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
  assert.equal(drafts.list().length, 1);
  disk.setItem(key, 'cut short');
  await drafts.write(draft);
  assert.deepEqual(stored().filter(text => text.startsWith('cut')), ['cut sho', 'cut shor', 'cut short']);
  // With no room for both, it stays where it was, and the design is not kept here.
  disk.clear(); disk.setItem(key, 'cut sho');
  disk.setItem = () => { throw new Error('Quota exceeded'); };
  const full = createBrowserDrafts(platformStudio(), disk, 'owner');
  assert.throws(() => full.write(draft), BrowserCopyError);
  full.discard('one');
  assert.deepEqual(stored(), ['cut sho']);
});

test('storage failures surface synchronously so leaving the page can warn instead of discarding a design', () => {
  const disk = storage(); disk.setItem = () => { throw new Error('Quota exceeded'); };
  const drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
  assert.throws(() => drafts.write({ document: createProject('one', 'Design'), expectedRevision: null }),
    (error: unknown) => error instanceof BrowserCopyError && /Quota/.test(error.message));
  assert.doesNotThrow(() => drafts.activate('one'), 'which design opens next time never stops the open one');
});

test('dropping a browser copy keeps the design: another tab may still write it', async () => {
  const disk = storage(), drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
  const draft = { document: createProject('one', 'Design'), expectedRevision: 1 };
  await drafts.write(draft); drafts.discard('one');
  assert.equal(drafts.read(), null); assert.equal(drafts.deleted('one'), false);
  await drafts.write({ ...draft, expectedRevision: 2 });
  assert.equal(drafts.read()?.expectedRevision, 2);
});

test('saving a scene after removing its room does not resurrect the previous room', () => {
  const scene = createEditorModel(platform).scene;
  const previous = { ...createProject('session', 'Room removal'), studio: rectangleStudio(400, 400) };
  const document = sceneToProject(previous, scene);
  assert.equal(document.studio, undefined); assert.ok(document.wardrobes.length);
});

function rolledBackDraft() {
  const room = addCeiling(rectangleStudio(400, 400), 'w1', 'box')!;
  const ceiling = room.ceilings![0]!;
  const outline = [{ t: 100, y: 200 }, { t: 200, y: 200 }, { t: 200, y: 260 }];
  const document = { ...createProject('kitchen', 'Kitchen'), studio: {
    ...room, ceilings: [
      { ...ceiling, id: 'retired-1', outline, sections: [{ u: 0, outline }, { u: 1, outline }] },
      { ...ceiling, id: 'retired-2', outline },
      ceiling,
    ],
  } };
  return { document, expectedRevision: 362, savedAt: '2026-10-23T09:00:00.000Z' };
}

for (const entry of ['active', 'requested', 'library'] as const) {
  test(`${entry}: rolled-back ceiling drafts reopen without changing the rest of the design`, () => {
    const disk = storage(), value = rolledBackDraft(), raw = JSON.stringify(value);
    const key = 'wardrobe:draft:owner:kitchen';
    disk.setItem(key, raw); disk.setItem('wardrobe:active:owner', 'kitchen');
    assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(value.document), /Unrecognized key/);
    const drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
    if (entry === 'library') assert.equal(drafts.list()[0]?.name, 'Kitchen');
    const recovered = entry === 'active' ? drafts.read() : drafts.read('kitchen');
    const document = { ...value.document, studio: { ...value.document.studio, ceilings: [value.document.studio.ceilings[2]] } };
    assert.deepEqual(recovered, { document, expectedRevision: 362 });
    assert.deepEqual(JSON.parse(disk.getItem(key)!), { ...value, document });
    const backup = 'wardrobe:recovery:owner:kitchen:before-ceiling-rollback';
    assert.equal(disk.getItem(backup), raw);
    assert.equal(drafts.list().length, 1, 'the backup never appears as another design');
    assert.deepEqual(createBrowserDrafts(platformStudio(), disk, 'owner').read(), recovered);
    assert.equal(disk.getItem(backup), raw, 'reopening keeps the original backup');
    assert.equal(createBrowserDrafts(platformStudio(), disk, 'other').read('kitchen'), null);
  });
}

test('a draft with shaped ceilings (outlines) reopens with every shape kept', () => {
  const room = addCeiling(addCeiling(rectangleStudio(400, 400), 'w1', 'pillar')!, 'w2', 'stepped')!;
  const document = { ...createProject('shaped', 'Shaped'), studio: room };
  const disk = storage(), key = 'wardrobe:draft:owner:shaped';
  disk.setItem(key, JSON.stringify({ document, expectedRevision: 3 }));
  const read = createBrowserDrafts(platformStudio(), disk, 'owner').read('shaped')!;
  assert.equal(read.document.studio?.ceilings?.length, 2);
  assert.ok(read.document.studio?.ceilings?.every(c => c.outline));
  assert.equal(disk.getItem('wardrobe:recovery:owner:shaped:before-ceiling-rollback'), null, 'nothing to recover');
});

test('ceiling recovery never hides other invalid fields or rewrites future formats', () => {
  for (const change of [{ schemaVersion: 99 }, { selection: {} }, { name: '' }]) {
    const disk = storage(), value = rolledBackDraft();
    const raw = JSON.stringify({ ...value, document: { ...value.document, ...change } });
    const key = 'wardrobe:draft:owner:kitchen'; disk.setItem(key, raw);
    const drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
    assert.deepEqual([drafts.read('kitchen'), drafts.unreadable('kitchen'), drafts.list()], [null, true, []]);
    assert.equal(disk.getItem(key), raw); assert.equal(disk.length, 1);
  }
});

test('ceiling recovery with no room for a backup opens the design and retains the original, when it is saved too', async () => {
  const disk = storage(), raw = JSON.stringify(rolledBackDraft());
  const key = 'wardrobe:draft:owner:kitchen'; disk.setItem(key, raw);
  const write = disk.setItem;
  disk.setItem = () => { throw new Error('Quota exceeded'); };
  const drafts = createBrowserDrafts(platformStudio(), disk, 'owner'), draft = drafts.read('kitchen')!;
  assert.deepEqual([draft.document.id, drafts.unreadable('kitchen')], ['kitchen', false]);
  assert.throws(() => drafts.write(draft), BrowserCopyError);
  drafts.discard('kitchen');
  assert.equal(disk.getItem(key), raw);
  disk.setItem = write;
  await drafts.write(draft);
  assert.deepEqual([drafts.read('kitchen'), textsOf(disk).includes(raw)], [draft, true]);
});

test('version 2 ceiling-shape drafts reopen from browser storage after the database is repaired', () => {
  const disk = storage();
  const studio = addCeiling(rectangleStudio(400, 400), 'w1', 'box')!;
  const document = { ...createProject('recovered', 'Recovered design'), studio };
  const incompatible = { ...document, schemaVersion: 2, studio: { ...studio,
    ceilings: studio.ceilings!.map(ceiling => ({ ...ceiling, shape: { rings: [], loops: [], controls: [] } })),
  } };
  const raw = JSON.stringify({ document: incompatible, expectedRevision: 306 });
  const key = 'wardrobe:draft:owner:recovered';
  disk.setItem(key, raw); disk.setItem('wardrobe:active:owner', 'recovered');
  const drafts = createBrowserDrafts(platformStudio(), disk, 'owner');
  assert.deepEqual(drafts.read(), { document, expectedRevision: 306 });
  assert.deepEqual(drafts.read('recovered'), { document, expectedRevision: 306 });
  assert.equal(disk.getItem('wardrobe:recovery:owner:recovered:before-ceiling-shape-rollback'), raw);
  assert.deepEqual(JSON.parse(disk.getItem(key)!).document, document);
});
