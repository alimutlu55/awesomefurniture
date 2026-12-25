// The page beside the editor: the person's designs and their AI images, one at a time (ALi, 23 December 2026: "we should show
// two selection Your designs, Your images"), with the way back to the design they came from.
import { openWorkspace, page } from '../helpers/mounted-editor';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { DesignImageView } from '../../src/pictures/application/projects/design-image';

const timeout = 60_000, WARDROBE = { kind: 'wardrobe', width: 240, shape: 'regular' } as const;
const image = (n: number, status: DesignImageView['status'] = 'ready'): DesignImageView =>
  ({ id: `a0000000-0000-4000-8000-00000000000${n}`, style: 'realistic', designId: null, status, failure: null, createdAt: '2026-12-23T12:00:00.000Z', availableUntil: status === 'ready' ? '2026-12-30T12:00:00.000Z' : null });

/** The app's workspace, with a server that keeps `images`. */
async function open(t: TestContext, images: DesignImageView[] = [], address?: string) {
  const server = { images, asked: [] as string[] };
  // The page's own `fetch` answers only for images: what else is asked for fails the test, as everywhere.
  const others = page.window.fetch;
  t.mock.method(page.window, 'fetch', async (path: string, init: RequestInit = {}) => {
    if (!String(path).startsWith('/api/design-images')) return /^\/|^blob:/.test(String(path)) ? new Response('oak', { headers: { 'Content-Type': 'image/webp' } }) : others(path);
    server.asked.push(`${init.method ?? 'GET'} ${path}`);
    if (init.method === 'POST') { server.images = [image(9, 'making'), ...server.images]; return Response.json({ image: server.images[0], credits: { balance: 20, cost: 10 } }, { status: 202 }); }
    if (path.endsWith('/file')) return new Response('picture', { headers: { 'Content-Type': 'image/jpeg' } });
    return Response.json({ images: server.images });
  });
  const workspace = await openWorkspace(t, WARDROBE, address), library = () => page.window.document.querySelector('#design-library')!.shadowRoot!;
  return { ...workspace, server, name: workspace.expected.document().name, id: workspace.expected.document().id, get editor() { return workspace.editor; },
    /** The tab that is chosen, and what the address says. */
    get at() {
      const { hidden } = page.window.document.querySelector<HTMLElement>('#design-library')!, chosen = library().querySelector('[role="tab"][aria-selected="true"]');
      return [hidden ? 'the editor' : chosen?.textContent?.trim(), new URL(page.window.location.href).searchParams.get('view')];
    },
    /** From the design to the images, as the window that orders one offers it. */
    async toImages() { await page.press('AI image'); await page.press('Your images'); },
    get cards() { return library().querySelectorAll('.ai-card').length; },
    /** Goes to an address of the page as the browser's Back and Forward do. */
    async goes(to: string) { page.window.history.replaceState(null, '', to); page.window.dispatchEvent(new page.window.PopStateEvent('popstate')); await page.pause(); } };
}

test('the page has two tabs, the designs and the images, and a way back to the design from both', { timeout }, async t => {
  const on = await open(t, [image(1)]);
  await on.toImages();
  assert.deepEqual([on.at, on.cards, on.editor], [['Your images', 'images'], 1, null]);
  assert.deepEqual(page.all('button', /^(New design|Select|Rename)$/), [], 'nothing of the designs is shown');
  await page.key('ArrowLeft');
  assert.deepEqual([on.at, on.cards], [['Your designs', 'designs'], 1]);
  page.the('button', 'New design');
  // The way back is above the tabs, and the design is in the list too.
  assert.equal(page.all('button', 'Open ' + on.name).length, 2);
  await page.press('Your images');
  assert.deepEqual(on.at, ['Your images', 'images']);
  await page.press('Open ' + on.name);
  assert.deepEqual([on.at[0], !!on.editor], ['the editor', true]);
  await page.press('Back to your designs');
  assert.deepEqual(on.at, ['Your designs', 'designs']);
});

test('the tools of the designs come and go with them, and make room for what can be done with a chosen one', { timeout }, async t => {
  const on = await open(t, [image(1)]), tools = () => [page.all('button', 'New design').length, page.all('field', 'Find a design').length, page.all('button', 'Rename').length];
  await on.toImages();
  assert.deepEqual([tools(), page.all('button', 'Select').length], [[0, 0, 0], 0]);
  await page.press('Your designs');
  assert.deepEqual(tools(), [1, 1, 0]);
  await page.press('Select');
  assert.deepEqual(tools(), [0, 0, 1]);
  await page.press('Done');
  assert.deepEqual(tools(), [1, 1, 0]);
});

test('the browser\'s Back leads from the two pages to the design, and Forward to the images again', { timeout }, async t => {
  const on = await open(t, [image(1)]);
  await on.toImages(); await page.press('Your designs'); await page.press('Your images');
  await on.goes('/editor/?session=' + on.id);
  assert.deepEqual([on.at[0], !!on.editor], ['the editor', true]);
  await on.goes('/editor/?view=images');
  assert.deepEqual([on.at, on.cards], [['Your images', 'images'], 1]);
});

test('the address of the images opens them', { timeout }, async t => {
  const on = await open(t, [image(1)], '/editor/?view=images');
  assert.deepEqual([on.at, on.cards, on.editor], [['Your images', 'images'], 1, null]);
});

test('an image goes on being made when its design is left: the tab says that something new waits', { timeout }, async t => {
  const on = await open(t);
  await page.press('AI image'); await page.pause(100); await page.press(/^Create image/); await page.press('Back to your designs');
  page.the('button', 'Your images');
  on.server.images = [image(9)];
  await page.pause(4000);
  await page.press('Your images New');
  assert.equal(on.cards, 1);
  await page.press('Your designs');
  page.the('button', 'Your images');
});

test('choosing designs ends when the person turns to their images', { timeout }, async t => {
  const on = await open(t);
  await on.toImages(); await page.press('Your designs'); await page.press('Select'); await page.press('Select ' + on.name);
  page.the('button', 'Rename');
  await page.press('Your images');
  assert.deepEqual(page.all('button', 'Rename'), []);
  await page.press('Your designs');
  page.the('button', 'Select');
});

test('each design has its own menu: rename, duplicate and delete, which asks first', { timeout }, async t => {
  const on = await open(t);
  await on.toImages(); await page.press('Your designs');
  const more = () => page.all('button', /^More /).length, all = () => page.all('button', /^(Rename|Duplicate|Delete)$/).length;
  assert.deepEqual([more(), all()], [1, 0]);
  await page.press('More ' + on.name);
  assert.deepEqual([all(), on.at[0]], [3, 'Your designs'], 'the design itself is not opened');
  await page.key('Escape');
  assert.equal(all(), 0);
  await page.press('More ' + on.name); await page.press('Duplicate');
  assert.deepEqual([more(), all()], [2, 0]);
  await page.press('More ' + on.name); await page.press('Delete');
  await page.press('Cancel');
  assert.equal(more(), 2, 'it asks first');
  await page.press('Select');
  assert.equal(more(), 0, 'choosing several has the bar instead');
});
