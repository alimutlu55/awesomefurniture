import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishLibrary } from '../../src/furniture/presentation/finish-library';
import { getDecor } from '../../src/catalogue/domain/materials/decor-catalog';

const white = getDecor(PLATFORM_STUDIO, 'egger-w1100-st9'), grey = getDecor(PLATFORM_STUDIO, 'egger-u702-st9');
test('finish shelves survive reopening and only show available finishes, newest first', () => {
  const values = new Map<string,string>();
  const document = { defaultView: { localStorage: { getItem: values.get.bind(values), setItem: values.set.bind(values) } } } as unknown as Document;
  const shelf = finishLibrary(document);
  shelf.toggle(white.id);
  shelf.remember(white.id);
  shelf.remember(grey.id);
  shelf.remember(white.id);
  const reopened = finishLibrary(document);
  assert.deepEqual(reopened.items('recent',[grey,white]),[white,grey]);
  assert.deepEqual(reopened.items('saved',[grey]),[]);
  assert.deepEqual(reopened.items('saved',[grey,white]),[white]);
  reopened.toggle(white.id);
  assert.deepEqual(finishLibrary(document).items('saved',[white]),[]);
});

test('blocked storage keeps finish favorites usable in memory', () => {
  const shelf = finishLibrary({ get defaultView() { throw new Error('Storage disabled'); } } as unknown as Document);
  shelf.toggle(white.id);
  assert.ok(shelf.has(white.id));
});
