// The whole editor opened in a browser that is in a bad way: it keeps nothing for the page, or what it kept cannot be read.
// The person gets an editor all the same, and is told.
import { openFound, openWorkspace, page } from '../helpers/mounted-editor';
import test from 'node:test';
import assert from 'node:assert/strict';
import { UNREADABLE_COPY } from '../../src/saving/application/browser-copy';
import { BLOCKED_STORAGE_MESSAGE } from '../../src/saving/infrastructure/persistence/blocked-storage';

/** With cookies blocked, a browser throws at the very name of its storage. */
function blockStorage() {
  for (const kind of ['localStorage', 'sessionStorage']) Object.defineProperty(page.window, kind, { configurable: true,
    get: () => { throw new page.window.DOMException('Access is denied for this document.', 'SecurityError'); } });
}
const unblockStorage = () => { for (const kind of ['localStorage', 'sessionStorage']) Reflect.deleteProperty(page.window, kind); };

test('the editor opens where the browser keeps nothing for the page, whatever the address asks for, and says so', async t => {
  t.after(unblockStorage);
  for (const address of ['/editor/', '/editor/?session=mine']) {
    const shown = await openFound(t, address, blockStorage);
    assert.equal(shown.notice(), BLOCKED_STORAGE_MESSAGE, address);
    await page.leave(); unblockStorage();
  }
});

test('the editor opens where the design it is to open cannot be read, and says so', async t => {
  for (const address of ['/editor/', '/editor/?session=mine']) {
    const shown = await openFound(t, address, () => {
      page.window.localStorage.setItem('wardrobe:draft:guest:mine', 'cut sho'); page.window.localStorage.setItem('wardrobe:active:guest', 'mine');
    });
    assert.equal(shown.notice(), UNREADABLE_COPY, address);
    assert.equal(page.window.localStorage.getItem('wardrobe:draft:guest:mine'), 'cut sho');
    await page.leave();
  }
});

test('a design opened from the library, or by the browser\'s Back button, says so too when its copy here cannot be read', { timeout: 60_000 }, async t => {
  const open = await openWorkspace(t, { kind: 'wardrobe', width: 240, shape: 'regular' }), { id, name } = open.expected.document();
  await open.tap(open.editor!, 0, 100, 30);
  await page.press('Size');
  await page.type('Width', '200');
  const address = page.window.location.href, back = async () => {
    page.window.history.replaceState(null, '', address);
    page.window.dispatchEvent(new page.window.PopStateEvent('popstate'));
    await page.pause();
  };
  for (const again of [() => page.press('Open ' + name), back]) {
    await page.press('Back to your designs');
    page.window.localStorage.setItem(`wardrobe:draft:guest:${id}`, 'cut sho');
    await again();
    assert.deepEqual([!!open.editor, open.notice()], [true, UNREADABLE_COPY]);
  }
});
