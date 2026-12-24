// The left bar in the editor: one section is always open beside the room, the one that fits what is chosen, until it is hidden.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openAgain, page } from '../helpers/mounted-editor';

const timeout = 120_000;
type Open = Awaited<ReturnType<typeof openAgain>>;
const root = (open: Open) => open.root.shadowRoot!;
const icons = (open: Open, state: string) => [...root(open).querySelectorAll<HTMLElement>(`[data-section][${state}="true"]`)].map(icon => icon.dataset.section);
/** The section that is marked, and how the bar stands. */
const bar = (open: Open) => `${open.control('app').dataset.leftBar ?? 'none'} ${icons(open, 'aria-current').join()}`.trim();
const title = (open: Open) => root(open).querySelector<HTMLElement>('.contextual-head')!.textContent ?? '';

/** Two wardrobes side by side, the first with a drawer in it. */
const wardrobes = (t: TestContext, count = 2) => openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => {
  kept.does(({ piece }) => piece.addMod('drawer'));
  for (let i = 1; i < count; i++) kept.does(({ scene }) => scene.addCabinet(true));
});
async function tapPiece(open: Open, index: number, y = 150) {
  const { x, z } = open.design().wardrobes[index]!;
  await open.tap(open.editor!, x, y, z + 30);
}

test('Add is open to begin with; a piece opens its inside, another piece keeps the section, and nothing chosen is Add again', { timeout }, async t => {
  const open = await wardrobes(t);
  assert.equal(bar(open), 'open add');
  await tapPiece(open, 0);
  assert.equal(bar(open), 'open fittings');
  await page.press('Finish');
  assert.equal(bar(open), 'open finish');
  await tapPiece(open, 1);
  assert.match(title(open), /^Wardrobe 2/);
  assert.equal(bar(open), 'open finish');
  await page.key('Escape');
  assert.match(title(open), /^All furniture/);
  assert.equal(bar(open), 'open add');
  assert.deepEqual(open.errors, []);
});

test('hidden, it stays down to its icons whatever is chosen, and opens at the section that is pressed', { timeout }, async t => {
  const open = await wardrobes(t);
  await page.press('Hide the bar');
  assert.equal(bar(open), 'hidden');
  await tapPiece(open, 0);
  assert.match(title(open), /^Wardrobe 1/);
  assert.equal(bar(open), 'hidden');
  assert.equal(page.window.localStorage.getItem('wardrobeForge.leftBarHidden'), '1');
  await page.press('Size');
  assert.equal(bar(open), 'open size');
  assert.equal(page.window.localStorage.getItem('wardrobeForge.leftBarHidden'), null);
  assert.deepEqual(open.errors, []);
});

test('a section the chosen part has not got opens for its piece; with several pieces and none chosen it asks for one', { timeout }, async t => {
  const open = await wardrobes(t);
  assert.deepEqual(icons(open, 'aria-disabled'), ['fittings', 'size', 'legs', 'make']);
  await page.press('Size');
  assert.equal(open.notice(), 'Choose a piece in the room first.');
  assert.equal(bar(open), 'open add');
  await tapPiece(open, 0);
  await tapPiece(open, 0, 20);
  assert.match(title(open), /^Drawer/);
  assert.deepEqual(icons(open, 'aria-disabled'), []);
  await page.press('Legs & top');
  assert.match(title(open), /^Wardrobe 1/);
  assert.equal(bar(open), 'open legs');
  assert.deepEqual(open.errors, []);
});

test('the only piece there is needs no choosing', { timeout }, async t => {
  const open = await wardrobes(t, 1);
  assert.deepEqual(icons(open, 'aria-disabled'), []);
  await page.press('Size');
  assert.match(title(open), /^Wardrobe 1/);
  assert.equal(bar(open), 'open size');
});

test('Make shows its parts and is left by any other section; Room and Add change what is worked on', { timeout }, async t => {
  const open = await wardrobes(t, 1);
  await page.press('Make');
  assert.match(title(open), /^Make/);
  assert.equal(bar(open), 'open make');
  await page.press('Finish');
  assert.match(title(open), /^Wardrobe 1/);
  assert.equal(bar(open), 'open finish');
  await page.press('Room');
  assert.match(title(open), /^Room/);
  assert.equal(bar(open), 'open room');
  await page.press('Add');
  assert.match(title(open), /^All furniture/);
  assert.equal(bar(open), 'open add');
  assert.deepEqual(open.errors, []);
});

test('a panel of no section lies over the open one, and gives it back when it closes', { timeout }, async t => {
  const open = await wardrobes(t, 1);
  await page.press('Menu');
  await page.press(/^Design check/);
  assert.equal(bar(open), 'open', 'no section is marked');
  await page.press('Close');
  assert.equal(bar(open), 'open add');
  assert.deepEqual(open.errors, []);
});
