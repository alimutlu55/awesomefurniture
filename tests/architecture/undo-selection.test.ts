// What is selected as Undo and Redo change the design: a step selects nothing by itself.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openAgain, page } from '../helpers/mounted-editor';

const timeout = 120_000;
type Open = Awaited<ReturnType<typeof openAgain>>;
const root = (open: Open) => open.root.shadowRoot!;
/** What the toolbar says is worked on. */
const title = (open: Open) => root(open).querySelector<HTMLElement>('.contextual-head')!.textContent ?? '';
const doors = (open: Open) => open.design().wardrobes.map(piece => piece.state.doors);
const panelOpen = (open: Open) => open.control('app').classList.contains('props-open');

/** A design of so many wardrobes with hinged doors, side by side. */
const wardrobes = (t: TestContext, count: number) => openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => {
  kept.does(({ piece }) => piece.setDoors('hinged'));
  for (let i = 1; i < count; i++) kept.does(({ scene }) => scene.addCabinet(true));
});
async function tapPiece(open: Open, index: number) {
  const { x, z } = open.design().wardrobes[index]!;
  await open.tap(open.editor!, x, 100, z + 30);
}

test('with nothing selected, Undo and Redo select nothing: the next choice in Fronts still goes to every piece', { timeout }, async t => {
  const open = await wardrobes(t, 2);
  await page.press('Fronts for every piece');
  await page.press('glass doors');
  await page.press('Undo');
  assert.match(title(open), /^All furniture/);
  assert.equal(root(open).querySelector<HTMLElement>('.hp')!.dataset.scope, 'several', 'the panel is still every piece’s');
  await page.press('Redo');
  assert.match(title(open), /^All furniture/);
  await page.press('hinged doors');
  assert.deepEqual(doors(open), ['hinged', 'hinged']);
  assert.deepEqual(open.errors, []);
});

test('with nothing selected, a fitting that an undone step brings back is not selected either: Delete has nothing to take', { timeout }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => { kept.does(({ piece }) => piece.addMod('drawer')); });
  const fittings = () => open.design().wardrobes[0]!.state.secs[0]!.map(item => item.k);
  const { x, z } = open.design().wardrobes[0]!, before = fittings();
  await tapPiece(open, 0);
  await open.tap(open.editor!, x, 20, z + 30);
  assert.match(title(open), /^Drawer/);
  await page.key('Delete');
  assert.notDeepEqual(fittings(), before);
  for (let i = 0; i < 3; i++) await page.key('Escape');
  await page.key('z', { ctrlKey: true });
  assert.match(title(open), /^All furniture/);
  await page.key('Delete');
  assert.match(title(open), /^All furniture/);
  assert.deepEqual(fittings(), before);
});

test('a selected piece that a step takes away lets go, with its panel; no other piece is selected for it', { timeout }, async t => {
  const open = await wardrobes(t, 1);
  await tapPiece(open, 0);
  await page.press('More');
  await page.press('Duplicate');
  assert.match(title(open), /^Wardrobe 2/);
  await page.press('Fronts');
  assert.equal(panelOpen(open), true);
  await page.press('Undo');
  assert.match(title(open), /^All furniture/);
  assert.equal(panelOpen(open), false);
  await page.press('Redo');
  assert.match(title(open), /^All furniture/);
  assert.deepEqual(open.errors, []);
});

for (const [count, left] of [[2, /^Wardrobe 2/], [1, /^Empty room/]] as const) test(`one of ${count} taken out and brought back is the selected one, as it was`, { timeout }, async t => {
  const open = await wardrobes(t, count);
  await tapPiece(open, 0);
  await page.press('Remove wardrobe 1');
  assert.match(title(open), left);
  await page.press('Undo');
  assert.match(title(open), /^Wardrobe 1/);
  assert.deepEqual(open.errors, []);
});

test('a tap beside the furniture lets the piece go with Fronts open too: the end of the doors’ tool selects nothing', { timeout }, async t => {
  const open = await wardrobes(t, 1);
  await tapPiece(open, 0);
  await page.press('Fronts');
  await open.tap(open.editor!, 190, 0, 190);
  assert.equal(panelOpen(open), false);
  assert.match(title(open), /^All furniture/);
});
