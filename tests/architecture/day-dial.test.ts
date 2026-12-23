// The room's light: its button stands in the top bar, and in the ⋮ menu where the bar has no room for it (phones). Which of
// the two is shown is the stylesheet's part.
import { page } from '../helpers/browser-page';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createDayDial } from '../../src/website/presentation/experience/day-dial';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';
import type { Mood } from '../../src/website/presentation/experience/mood-control';

function visit(t: TestContext) {
  const { document } = page.window, app = document.createElement('div'), lifetime = createEditorLifetime();
  app.innerHTML = '<div class="bar"><button class="menu-button">Menu</button></div><div class="menu"><button class="mi">Storage</button></div>';
  document.body.replaceChildren(app);
  const at = <T extends HTMLElement = HTMLElement>(selector: string) => app.querySelector<T>(selector)!, asked = { closed: 0 };
  let mood = { look: 'living', hour: 12, lamp: 'auto' } as unknown as Mood;
  const dial = createDayDial({ bar: at('.bar'), menuAnchor: at('.menu .mi'), menuButton: at('.menu-button'), closeMenu: () => { asked.closed++; }, container: app, document: document as never, lifetime, view: null,
    toolbar: () => null, mood: () => mood, change: next => { mood = { ...mood, ...next }; dial.render(); }, now: () => 9 });
  t.after(() => { lifetime.dispose(); dial.dispose(); app.remove(); });
  return { dial, asked, at, button: at('.xp-day-button'), item: at('.menu .mi'), get focused() { return document.activeElement?.className; } };
}

test('the light is in the menu too: the time stands beside its name, and choosing it closes the menu and opens the dial', t => {
  const on = visit(t);
  assert.equal(on.item.textContent, 'Light12:00');
  assert.equal(on.item.getAttribute('role'), 'menuitem');
  on.item.click();
  assert.deepEqual([on.dial.open(), on.asked.closed, on.item.getAttribute('aria-expanded'), on.button.getAttribute('aria-expanded')], [true, 1, 'true', 'true']);
  const range = on.at<HTMLInputElement>('input'); range.value = String(21 * 60);
  range.dispatchEvent(new page.window.Event('change', { bubbles: true }));
  assert.equal(on.item.textContent, 'Light21:00');
  on.item.click();
  assert.deepEqual([on.dial.open(), on.asked.closed], [false, 2]);
});

test('Escape closes the dial and gives the keyboard back to what is there to open it', t => {
  const on = visit(t), escape = () => { on.at('input').focus(); on.at('input').dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); };
  on.button.click(); escape();
  assert.deepEqual([on.dial.open(), on.focused], [false, on.button.className]);
  on.button.focus = () => {}; // Put away on a phone, it takes no focus.
  on.item.click(); escape();
  assert.deepEqual([on.dial.open(), on.focused], [false, 'menu-button']);
});
