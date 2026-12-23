// The room's light: its button stands in the top bar, on phones too.
import { page } from '../helpers/browser-page';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createDayDial } from '../../src/website/presentation/experience/day-dial';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';
import type { Mood } from '../../src/website/presentation/experience/mood-control';

function visit(t: TestContext) {
  const { document } = page.window, app = document.createElement('div'), lifetime = createEditorLifetime();
  app.innerHTML = '<div class="bar"><button>Menu</button></div>';
  document.body.replaceChildren(app);
  const at = <T extends HTMLElement = HTMLElement>(selector: string) => app.querySelector<T>(selector)!;
  let mood = { look: 'living', hour: 12, lamp: 'auto' } as unknown as Mood;
  const dial = createDayDial({ bar: at('.bar'), container: app, document: document as never, lifetime, view: null,
    toolbar: () => null, mood: () => mood, change: next => { mood = { ...mood, ...next }; dial.render(); }, now: () => 9 });
  t.after(() => { lifetime.dispose(); dial.dispose(); app.remove(); });
  return { dial, at, button: at('.xp-day-button'), get focused() { return document.activeElement?.className; } };
}

test('the button in the bar shows the time of day, and opens and closes the dial', t => {
  const on = visit(t);
  assert.deepEqual([on.at('.bar').firstElementChild, on.button.textContent, on.button.getAttribute('aria-label')], [on.button, '12:00', 'Light: 12:00']);
  on.button.click();
  assert.deepEqual([on.dial.open(), on.button.getAttribute('aria-expanded')], [true, 'true']);
  const range = on.at<HTMLInputElement>('input'); range.value = String(21 * 60);
  range.dispatchEvent(new page.window.Event('change', { bubbles: true }));
  assert.equal(on.button.textContent, '21:00');
  on.button.click();
  assert.deepEqual([on.dial.open(), on.button.getAttribute('aria-expanded')], [false, 'false']);
});

test('Escape closes the dial and gives the keyboard back to its button', t => {
  const on = visit(t);
  on.button.click(); on.at('input').focus();
  on.at('input').dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.deepEqual([on.dial.open(), on.focused], [false, on.button.className]);
});
