// The Fronts panel beside the design: its parts (door-panel.ts, doors-scope.ts, equal-doors-offer.ts) and the columns on
// the piece itself (door-mode.ts) hear of an edit and of the panel; none of them looks for one by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createChanges } from '../../src/editing/application/changes';
import { createRedraws, editsAndPreviews } from '../../src/editing/application/redraws';
import { openAgain, openEditor, page } from '../helpers/mounted-editor';

const timeout = 120_000;
type Open = Awaited<ReturnType<typeof openEditor>>;
const root = (open: Open) => open.root.shadowRoot!;
const chosen = (open: Open, selector: string) => [...root(open).querySelectorAll<HTMLElement>(selector)].filter(b => b.classList.contains('on')).map(b => b.dataset.d);
const mixed = (open: Open, row: string) => { const note = root(open).querySelector<HTMLElement>(`${row} .hp-mixed`); return !!note && !note.hidden; };
const marks = (open: Open) => { const layer = root(open).querySelector<HTMLElement>('.door-marks')!; return layer.hidden ? null : layer; };
const detail = (open: Open) => root(open).querySelector<HTMLElement>('.contextual-head')!.textContent;

test('every edit is heard, and each step of one under a hand; the room alone moving is no edit', () => {
  const changes = createChanges(), redraws = createRedraws();
  let heard = 0;
  const deaf = editsAndPreviews(changes, redraws).listen(() => { heard++; });
  changes.tell(); redraws.tell(); redraws.tell('room');
  assert.equal(heard, 2);
  deaf(); changes.tell(); redraws.tell();
  assert.equal(heard, 2);
});

test('one piece: the panel and the columns on the piece follow the panel, an edit and an undo', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'wardrobe', width: 180, shape: 'regular' });
  await open.tap(open.editor!, 0, 100, 30);
  assert.equal(marks(open), null);
  await page.press('Fronts');
  const wide = marks(open)?.textContent;
  assert.match(wide ?? '', /too wide for doors/, 'the space is marked as the panel opens');
  await page.press('Sliding doors');
  assert.notEqual(marks(open)!.textContent, wide, 'an edit is followed');
  await page.press('Undo');
  assert.equal(marks(open)!.textContent, wide, 'and an undo');
  await page.press('Close settings');
  assert.equal(marks(open), null, 'gone with the panel');
  assert.deepEqual(open.errors, []);
});

test('doors that differ are offered to be made equal, and a column of the piece shows its own doors', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'wardrobe', width: 200, shape: 'regular' });
  const offer = () => { const button = root(open).querySelector<HTMLElement>('[data-doors-equal]')!; return button.hidden ? null : button.querySelector('small')!.textContent; };
  const cards = () => root(open).querySelectorAll('.dm-column:not([hidden]) [data-column-doors]').length;
  await open.tap(open.editor!, 0, 100, 30);
  await page.press('Fronts');
  await page.press('Add divider');
  root(open).querySelector<HTMLElement>('.fd-grip')!.focus();
  await page.key('ArrowRight', { shiftKey: true });
  await page.press('Place divider');
  assert.equal(offer(), null, 'no doors yet');
  await page.press('hinged doors');
  assert.equal(offer(), '4 doors, 49.8 cm each');
  root(open).querySelector<HTMLElement>('[data-doors-equal]')!.click();
  await page.pause();
  assert.equal(offer(), null, 'made equal');
  await page.press('Undo');
  assert.equal(offer(), '4 doors, 49.8 cm each');
  await page.press('Close settings');
  await page.press('Fronts');
  assert.equal(cards(), 0);
  await open.tap(open.editor!, -50, 100, 30);
  assert.ok(cards() > 1, 'the ways the doors of the column can hang');
  await page.press('All doors');
  assert.equal(cards(), 0);
  // With nothing selected no tool starts as the panel opens: only the panel itself says that it is there.
  await open.tap(open.editor!, -50, 100, 30);
  await page.press('Close settings');
  await page.press('More');
  await page.press('Duplicate');
  await page.key('Escape');
  await page.key('Escape');
  await page.press('Fronts for every piece');
  assert.equal(cards(), 0, 'no column of one piece');
  assert.equal(offer(), '2 pieces');
  assert.deepEqual(open.errors, []);
});

test('the room is shown from an open Fronts panel: the doors being chosen do not call the furniture back', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'wardrobe', width: 180, shape: 'regular' });
  await open.tap(open.editor!, 0, 100, 30);
  await page.press('Fronts');
  await page.press('Room');
  assert.equal(open.control('app').dataset.viewMode, 'studio');
  assert.equal(marks(open), null);
});

test('several pieces: a choice they share is on, one they differ in says Mixed, also after an undo', { timeout }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => {
    kept.does(({ piece }) => piece.setDoors('hinged'));
    kept.does(({ scene }) => scene.addCabinet(true));
    kept.does(({ piece }) => piece.setDoors('glass'));
  });
  await page.press('Fronts for every piece');
  assert.equal(mixed(open, '[data-door-type]'), true);
  assert.deepEqual(chosen(open, '[data-door-type] [data-d]'), []);
  await page.press('hinged doors');
  assert.equal(mixed(open, '[data-door-type]'), false);
  assert.deepEqual(chosen(open, '[data-door-type] [data-d]'), ['hinged']);
  await page.press('Undo');
  assert.equal(mixed(open, '[data-door-type]'), true);
  assert.deepEqual(chosen(open, '[data-door-type] [data-d]'), []);
  // One piece of them chosen: the panel is that one's.
  await open.tap(open.editor!, open.design().wardrobes[1]!.x, 100, open.design().wardrobes[1]!.z + 30);
  await page.press('Fronts');
  assert.equal(root(open).querySelector<HTMLElement>('.hp')!.dataset.scope, undefined);
  assert.equal(mixed(open, '[data-door-type]'), false);
  assert.deepEqual(chosen(open, '[data-door-type] [data-d]'), ['glass']);
});

test('a board that is placed for doors: the toolbar says what is left each side as it moves', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'wardrobe', width: 240, shape: 'regular' });
  await open.tap(open.editor!, 0, 100, 30);
  await page.press('Fronts');
  await page.press('Add divider');
  assert.match(detail(open)!, /120 cm left, 120 cm right/);
  const grip = root(open).querySelector<HTMLElement>('.fd-grip')!;
  grip.focus();
  await page.key('ArrowRight');
  assert.match(detail(open)!, /121 cm left, 119 cm right/);
  await page.press('Cancel');
  assert.ok(marks(open), 'the panel is back, with the columns');
});
