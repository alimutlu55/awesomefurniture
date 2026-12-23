// The "AI image" button in the editor's top bar, beside the views on the left: on a phone the two bars share one line.
import { page } from '../helpers/browser-page';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createImageButton } from '../../src/pictures/presentation/image-button';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';

test('the button keeps its name only where the two bars stay apart; a screen reader always hears it', async t => {
  page.open('/editor/', '<div id="app"><div id="view-modes"></div><div id="topright"></div></div>');
  const { document } = page.window, $ = (selector: string) => document.querySelector<HTMLElement>(selector)!, lifetime = createEditorLifetime(), seen: Element[] = [];
  let resized = () => {};
  const browser = document.defaultView!, { ResizeObserver: own } = browser;
  browser.ResizeObserver = class { constructor(act: () => void) { resized = act; } observe(at: Element) { seen.push(at); } disconnect() {} } as never;
  t.after(() => { browser.ResizeObserver = own; lifetime.dispose(); });
  // The views end at `views`; the bar on the right starts where its button's name lets it.
  let views = 190, width = 390;
  $('#view-modes').getBoundingClientRect = () => ({ right: views }) as DOMRect;
  $('#topright').getBoundingClientRect = () => ({ left: width - ($('.ai-image-button--short') ? 100 : $('.ai-image-button').textContent === 'AI image' ? 160 : 190) }) as DOMRect;
  let opened = 0;
  const button = createImageButton({ dom: { host: $('#app'), $ } as never, lifetime: lifetime as never, open: () => { opened++; } });
  const short = async () => { await page.pause(20); return !!$('.ai-image-button--short'); };
  assert.equal(await short(), false);
  button.show(true);
  assert.equal(await short(), false, '10 px are left');
  views = 210; resized();
  assert.equal(await short(), true, 'the words of another language are longer');
  button.show(false);
  assert.equal(await short(), false);
  width = 360; resized();
  assert.equal(await short(), true);
  await page.press('AI image', 0);
  assert.deepEqual([opened, seen.map(at => at.id)], [1, ['view-modes', 'app']]);
});
