// The layer and what is chosen in it hold in the plan and in the model alike: what is locked stays locked, to the pointer and
// to the keys, and a choice goes to the piece the page names. The view stays where it is, and marks what is wrong with that piece.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openAgain, page } from '../helpers/mounted-editor';

const timeout = 120_000;
type Open = Awaited<ReturnType<typeof openAgain>>;
const root = (open: Open) => open.root.shadowRoot!;
/** What the switch at the top says: the layer, and what is chosen in it. */
const path = (open: Open) => [...root(open).querySelectorAll('[data-view-mode][aria-pressed="true"],[data-chosen]')].map(step => step.textContent!.trim()).join(' / ');
const focused = (open: Open) => (root(open).activeElement as HTMLElement | null)?.textContent?.trim();
const wardrobes = (t: TestContext, count: number) => openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, ({ does }) => {
  does(({ piece }) => piece.addMod('drawer'));
  for (let i = 1; i < count; i++) does(({ scene }) => scene.addCabinet(true));
});
const at = (open: Open, index: number, y = 115) => { const { x, z } = open.design().wardrobes[index]!; return [x, y, z + 30] as const; };
/** A press on the plan, on what `selector` finds. */
async function tapPlan(open: Open, selector: string, x = 300, y = 300) {
  const plan = root(open).querySelector<SVGSVGElement>('.sp2d-svg')!, on = root(open).querySelector(selector)!;
  plan.setPointerCapture ??= () => {};
  for (const type of ['pointerdown', 'pointerup']) on.dispatchEvent(new page.window.PointerEvent(type, { bubbles: true, composed: true, button: 0, clientX: x, clientY: y, pointerId: 1 }));
  await page.pause(400);
}

test('pieces picked on the model are let go with it: on the plan a choice goes to the piece that is chosen there', { timeout }, async t => {
  const open = await wardrobes(t, 3), doors = () => open.design().wardrobes.map(({ state }) => state.doors);
  await page.press('Select');
  for (const index of [0, 2]) await open.tap(open.editor!, ...at(open, index));
  await page.press('2D');
  await tapPlan(open, `[data-cabinet-id="${open.design().wardrobes[1]!.id}"] polygon`);
  assert.equal(path(open), 'Furniture / Wardrobe 2');
  await page.press('Fronts');
  await page.press('hinged doors');
  assert.deepEqual(doors(), ['none', 'hinged', 'none']);
  assert.deepEqual(open.errors, []);
});

test('drawing walls ends with Room, and the keys of the furniture do nothing in it', { timeout }, async t => {
  const open = await wardrobes(t, 2), walls = () => open.design().studio!.walls.length;
  await page.press('Room');
  await page.press('Size');
  await page.press(/^Rectangle/);
  for (const view of ['3D', '2D']) {
    await page.press(view);
    (root(open).activeElement as HTMLElement | null)?.blur();
    for (const key of ['ArrowRight', 'ArrowDown', 'Backspace', 'Delete', 'd']) await page.key(key);
    assert.equal(path(open), 'Room', view);
  }
  const before = open.design().wardrobes;
  await page.key('w');
  await page.press('Furniture');
  for (const [x, y] of [[100, 100], [500, 100], [500, 400]] as const) await tapPlan(open, '.sp2d-svg', x, y);
  assert.equal(walls(), 4);
  assert.ok(!root(open).querySelector('.sp2d-svg')!.classList.contains('drawing-wall'));
  assert.deepEqual(open.design().wardrobes, before);
  assert.deepEqual(open.errors, []);
});

test('the view stays where it is, whatever is chosen and however it was', { timeout }, async t => {
  const open = await wardrobes(t, 4), mark = at(open, 1);
  const seen = async () => { await page.pause(1500); const { x, y } = open.editor!.projectPoint(...mark); return [x, y].map(part => part.toFixed(4)); };
  const before = await seen();
  await open.tap(open.editor!, ...at(open, 0));
  assert.deepEqual([path(open), await seen()], ['Furniture / Wardrobe 1', before]);
  await page.press('Fronts');
  assert.deepEqual(await seen(), before, 'nor for its fronts');
  await page.press('2D');
  await tapPlan(open, `[data-cabinet-id="${open.design().wardrobes[3]!.id}"] polygon`);
  await page.press('3D');
  assert.deepEqual([path(open), await seen()], ['Furniture / Wardrobe 4', before], 'chosen on the plan');
  await page.press('Duplicate');
  assert.deepEqual(await seen(), before, 'a copy');
  await page.press('Furniture');
  assert.deepEqual([path(open), await seen()], ['Furniture', before], 'let go of');
  assert.deepEqual(open.errors, []);
});

test('a piece with a problem is marked again once Make has closed, and a step back keeps the keyboard where it is', { timeout }, async t => {
  const open = await wardrobes(t, 2), marks = () => root(open).querySelectorAll('.pp-mark.problem').length;
  await open.tap(open.editor!, ...at(open, 0, 150));
  await page.press('Size');
  await page.type(/^Width/, '300');
  await page.until(() => marks() > 0);
  const marked = marks();
  await page.press('Make');
  assert.equal(marks(), 0);
  await page.press('Done');
  assert.equal(marks(), marked);
  await open.tap(open.editor!, ...at(open, 0, 20));
  const step = root(open).querySelector<HTMLElement>('[data-chosen="1"]')!;
  assert.notEqual(path(open), 'Furniture / Wardrobe 1');
  step.focus(); step.click();
  await page.pause();
  assert.deepEqual([path(open), focused(open)], ['Furniture / Wardrobe 1', 'Wardrobe 1']);
  assert.deepEqual(open.errors, []);
});
