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

/** Which of the two panels of Make is open. */
const shown = (open: Open) => ['make-page', 'make-panel'].filter(name => root(open).querySelector(`.${name}.show`)).join();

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
  assert.deepEqual(icons(open, 'aria-disabled'), ['fittings', 'size', 'legs'], 'the workshop is for the design as it stands');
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

test('Make shows its page, and its card the parts of the piece; any other section leaves it; Room and Add change what is worked on', { timeout }, async t => {
  const open = await wardrobes(t, 1);
  await page.press('Make');
  assert.equal(shown(open), 'make-page');
  await page.press('Open');
  assert.match(title(open), /^Make/);
  assert.deepEqual([bar(open), shown(open)], ['open make', 'make-panel']);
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

/** The tools on the toolbar, and what the settings panel is about. */
const tools = (open: Open) => [...root(open).querySelectorAll<HTMLElement>('.contextual-actions [data-action]')].filter(tool => !tool.hidden).map(tool => tool.dataset.action);
const panel = (open: Open) => open.control('left-title').textContent;
/** Presses a card of the room's own in the Add sheet: the stylesheets show it by its category. */
async function addToRoom(open: Open, card: string) {
  root(open).querySelector<HTMLElement>(card)!.click();
  await page.pause();
}

test('a toilet and a door of the room have every tool: their own sections, and beside them what no section opens with', { timeout }, async t => {
  const open = await wardrobes(t);
  await page.press('Room');
  await page.press('Rectangle room');
  await addToRoom(open, '[data-add-fixture="toilet"]');
  assert.match(title(open), /^Toilet/);
  assert.equal(bar(open), 'open size');
  assert.deepEqual(tools(open), ['fixture-type', 'duplicate']);
  await page.press('Finish');
  assert.match(title(open), /^Toilet/);
  assert.deepEqual([bar(open), panel(open)], ['open finish', 'Finish']);
  await page.press('How it is fitted');
  assert.deepEqual([bar(open), panel(open)], ['open size', 'Type']);
  await page.press('Size');
  assert.deepEqual([bar(open), panel(open)], ['open size', 'Size']);
  await page.press('Room');
  await open.tap(open.editor!, 0, 235, Math.min(...open.design().studio!.corners.map(corner => corner.z)) + 5);
  assert.match(title(open), /^Wall/);
  await addToRoom(open, '[data-add-room="door"]');
  assert.match(title(open), /^Door/);
  assert.deepEqual([bar(open), panel(open), tools(open)], ['open size', 'Size', ['door-opens', 'duplicate']]);
  await page.press('Opens');
  assert.deepEqual([bar(open), panel(open)], ['open size', 'Opens']);
  assert.deepEqual(open.errors, []);
});

test('a section that is opened ends Measure, and Fronts does not start again under it', { timeout }, async t => {
  const open = await wardrobes(t, 1), measuring = () => open.control('view').classList.contains('measuring');
  await tapPiece(open, 0);
  await page.press('Fronts');
  assert.ok(root(open).querySelector('.door-marks:not([hidden])'), 'a tap chooses a column');
  await page.press('Measure');
  assert.ok(measuring());
  assert.equal(bar(open), 'open fittings');
  assert.equal(root(open).querySelector('.door-marks:not([hidden])'), null);
  await page.press('Make');
  assert.ok(!measuring());
  assert.equal(bar(open), 'open make');
  await page.press('Room');
  await page.press('Rectangle room');
  await page.press('Measure');
  await page.press('Open plan');
  assert.ok(!measuring(), 'nothing is measured on the plan');
  assert.deepEqual(open.errors, []);
});

test('a section is open whatever is pressed: one that has nothing to change yet leaves the open one, and the open one stays', { timeout }, async t => {
  const open = await wardrobes(t);
  await page.press('Select several');
  await page.press('Finish');
  assert.equal(open.notice(), 'Tap the pieces to change first.');
  assert.equal(bar(open), 'open add');
  await page.press('Back');
  await tapPiece(open, 0);
  await page.press('Make');
  await page.press('Make');
  assert.deepEqual([bar(open), shown(open)], ['open make', 'make-page']);
  assert.deepEqual(open.errors, []);
});

test('the plan leads back to where it was opened from', { timeout }, async t => {
  const open = await wardrobes(t, 1), where = () => `${open.control('app').dataset.viewMode} ${open.control('app').dataset.studioView}`;
  await page.press('The room from above');
  assert.equal(where(), 'studio 2d');
  await page.press('3D room');
  assert.equal(where(), 'furniture 3d');
  await page.press('Room');
  await page.press('The room from above');
  assert.equal(where(), 'studio 2d');
  await page.press('3D room');
  assert.equal(where(), 'studio 3d', 'the second time it was opened from the room');
});
