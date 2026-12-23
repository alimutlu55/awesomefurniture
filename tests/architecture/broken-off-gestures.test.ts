// A gesture that is broken off, in the whole editor: Escape is pressed, the window is left, or the system takes the pointer
// away while a piece, a fitting or the edge of a fitting follows it. What was held goes back where it was, nothing is left to
// undo, letting go afterwards does nothing more, and the same gesture taken to its end the next time does what it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openEditor, page } from '../helpers/mounted-editor';

/** Far more than a case takes on a busy machine: one that hangs fails (ms). */
const timeout = 120_000;
type Place = { x: number; y: number };

/** What breaks a gesture off, on the element that holds the pointer. */
const BREAKS: Record<string, (held: HTMLElement) => void> = {
  'Escape': held => { held.dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true })); },
  'the window left': () => { page.window.dispatchEvent(new page.window.Event('blur')); },
  'the pointer lost': held => { pointer(held, 'lostpointercapture', { x: 0, y: 0 }); },
};
function pointer(on: HTMLElement, kind: string, at: Place) {
  on.dispatchEvent(new page.window.PointerEvent(kind, { bubbles: true, composed: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true,
    clientX: at.x * page.window.innerWidth, clientY: at.y * page.window.innerHeight }));
}

test('a gesture broken off leaves the design as it was, and the next one works', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'wardrobe', width: 240, shape: 'regular' }), editor = open.editor!, picture = page.the('picture', /^Wardrobe editor/);
  const piece = () => { assert.deepEqual(open.errors, []); return open.design().wardrobes[0]!; }, drawer = () => piece().state.secs[0]![0]!;
  const at = (x: number, y: number) => editor.projectPoint(x, y, 30);
  /** The design, and whether what was undone last can still be done again: a new step to undo would end that. */
  const now = () => ({ x: piece().x, fittings: JSON.stringify(piece().state.secs), redo: !(page.the('button', 'Redo') as HTMLButtonElement).disabled });

  /** Takes hold at the first place and goes to the others: broken off there, and let go only then; taken to its end with what
   * was held still chosen, and undone. `moved`: what the end shows. */
  async function both(held: () => HTMLElement, [from, ...to]: Place[], by: string, moved: () => void) {
    const before = now();
    pointer(held(), 'pointerdown', from!);
    for (const place of to) pointer(held(), 'pointermove', place);
    BREAKS[by]!(held());
    pointer(held(), 'pointermove', from!);
    pointer(held(), 'pointerup', to.at(-1)!);
    await page.pause();
    assert.deepEqual(now(), before, 'it goes back');
    await page.drag(held(), from!, to);
    moved();
    await page.press('Undo');
    assert.deepEqual(now(), before);
  }

  const edge = () => page.the('button', 'Resize item height from the top'), down = [at(0, 26), at(0, 24), at(0, 20)];
  await open.tap(editor, 0, 100, 30);
  await page.press('Fittings');
  await page.press('Drawer');
  const height = drawer().h;
  await open.tap(editor, 0, 12, 30);
  await page.drag(edge(), down[0]!, down.slice(1));
  await page.press('Undo');

  for (const by of Object.keys(BREAKS)) await t.test('the edge of a fitting, by ' + by, async () => {
    await open.tap(editor, 0, 12, 30);
    await both(edge, down, by, () => assert.ok(drawer().h < height - 3, 'it is lowered: ' + drawer().h));
  });

  for (const by of Object.keys(BREAKS)) await t.test('a fitting, by ' + by, async () => {
    await open.tap(editor, 0, 12, 30);
    await both(() => picture, [at(0, 14), at(0, 60), at(0, 100)], by, () => assert.ok(drawer().y! > 70, 'it goes up: ' + drawer().y));
  });

  await t.test('back to the piece', async () => { await page.key('Escape'); await page.key('Escape'); });
  for (const by of Object.keys(BREAKS)) await t.test('a piece, by ' + by, async () => {
    await both(() => picture, [at(-90, 100), at(-80, 100), at(-40, 100)], by, () => assert.equal(piece().x, 37));
  });
});
