// Paint has two searches: the bar's beside the room, and the one behind the magnifier in a phone's sheet. Only that of the
// layout in use is asked, so that a window that is made narrow does not keep a word nobody sees.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { createStudioPaintPanel } from '../../src/room/presentation/studio-paint-panel';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';

const document = page.window.document as unknown as Document;

test('Paint asks the search of the layout in use, and its own tile gives way while that one is asked', async () => {
  const studio = rectangleStudio(400, 300), bar = document.createElement('div');
  bar.dataset.leftBar = 'open';
  document.body.append(bar);
  const { root, render } = createStudioPaintPanel({ document, getStudio: () => studio, getSelection: () => ({ kind: 'wall', id: studio.walls[0]!.id }), whole: () => false,
    editStudio: () => false, listen: (target, type, hears) => { target.addEventListener(type, hears); } });
  const type = (field: string, word: string) => { const input = root.querySelector<HTMLInputElement>(field)!; input.value = word; input.dispatchEvent(new page.window.Event('input', { bubbles: true }) as unknown as Event); };
  const press = (selector: string) => { root.querySelector<HTMLElement>(selector)!.click(); };
  const now = () => [[...root.querySelectorAll('.mp-row h4')].some(heading => heading.textContent!.startsWith('Results')), root.classList.contains('searching')];
  bar.append(root);
  render();
  for (let i = 0; i < 100 && !root.querySelector('.mp-row'); i++) await new Promise(done => { setImmediate(done); });
  assert.deepEqual(now(), [false, false]);
  type('.bar-find input', 'white');
  assert.deepEqual(now(), [true, true]);
  // The window is made narrow: a sheet, whose search is still closed.
  document.body.append(root);
  render();
  assert.deepEqual(now(), [false, false]);
  press('[data-mp-search]');
  type('.mp-search', 'white');
  assert.deepEqual(now(), [true, true]);
  type('.mp-search', '');
  assert.deepEqual(now(), [false, true], 'the search stays open without a word');
  press('[data-mp-cancel]');
  assert.deepEqual(now(), [false, false]);
  bar.remove(); root.remove();
});
