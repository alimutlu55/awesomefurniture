// The "AI image" button in the editor's top bar.
import { page } from '../helpers/browser-page';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createImageButton } from '../../src/pictures/presentation/image-button';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';

test('the button says whether an image is being made, and opens the window', async t => {
  page.open('/editor/', '<div id="app"><div id="topright"></div></div>');
  const { document } = page.window, $ = (selector: string) => document.querySelector<HTMLElement>(selector)!, lifetime = createEditorLifetime();
  t.after(() => lifetime.dispose());
  let opened = 0;
  const button = createImageButton({ dom: { host: $('#app'), $ } as never, lifetime: lifetime as never, open: () => { opened++; } });
  const said = () => [$('.ai-image-button').textContent, !!$('.ai-image-button--making')];
  button.show(true);
  assert.deepEqual(said(), ['Creating…', true]);
  button.show(false);
  assert.deepEqual(said(), ['AI image', false]);
  await page.press('AI image', 0);
  assert.equal(opened, 1);
});
