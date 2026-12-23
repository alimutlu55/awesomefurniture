// The Fronts panel for every piece, with nothing selected: each of its choices goes to each piece, in one undo step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openAgain, page } from '../helpers/mounted-editor';

const CHOICES = ['d="hinged"', 'front-style="slatted"', 'front-reveal="4"', 'front-overlay="inset"', 'handle-kind="bow"', 'handle-size="160"',
  'handle-finish="matte_black"', 'accessory-finish="matte_black"', 'handle-none', 'd="none"', 'drawer-fronts="overlay"', 'drawer-sizing="growing"'];

test('every choice in Fronts goes to every piece, and an undo takes it back from all of them', { timeout: 120_000 }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => {
    kept.does(({ piece }) => piece.setDoors('glass'));
    for (let k = 0; k < 2; k++) kept.does(({ piece }) => piece.addMod('drawer'));
    kept.does(({ scene }) => scene.addCabinet(true));
  });
  const states = () => open.design().wardrobes.map(piece => JSON.stringify(piece.state));
  await page.press('Fronts for every piece');
  const steps = [states()];
  for (const choice of CHOICES) {
    open.root.shadowRoot!.querySelector<HTMLElement>(`.hp [data-${choice}]`)!.click();
    await page.pause();
    steps.push(states());
    assert.deepEqual(steps.at(-1)!.map((state, i) => state !== steps.at(-2)![i]), [true, true], choice);
  }
  for (const choice of [...CHOICES].reverse()) {
    await page.press('Undo');
    steps.pop();
    assert.deepEqual(states(), steps.at(-1), `${choice}: undone`);
  }
  assert.deepEqual(open.errors, []);
});
