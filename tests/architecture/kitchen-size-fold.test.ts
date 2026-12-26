import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Window } from 'happy-dom';
import { APP_LANGUAGES } from '../../src/kit/presentation/i18n/languages';
import { bindKitchenConstruction, type BindKitchenConstructionPorts } from '../../src/layout/presentation/kitchen-construction-fields';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

/** Plinth, panels and thicknesses stand folded in a kitchen cabinet's Size. */
test('what a workshop sets is called "Advanced settings", a name every language has and no style hides', () => {
  const window = new Window({ url: 'http://localhost' }), document = window.document as unknown as Document;
  const style = document.createElement('style');
  style.textContent = readFileSync('src/editor/presentation/editor.css', 'utf8');
  document.head.append(style);
  document.body.innerHTML = '<div id="sliders"></div>';
  bindKitchenConstruction({ studioCtx: PLATFORM_STUDIO, dom: { document, $: (query: string) => document.querySelector(query) }, lifetime: { listen() {} } } as unknown as BindKitchenConstructionPorts & { studioCtx: typeof PLATFORM_STUDIO });
  const name = document.querySelector('#sliders details>summary>b')!;
  assert.equal(name.textContent, 'Advanced settings');
  assert.notEqual(window.getComputedStyle(name as never).display, 'none');
  for (const { code: language } of APP_LANGUAGES.filter(({ code: language }) => language !== 'en')) {
    assert.ok(name.textContent in JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${language}.json`, 'utf8')), language);
  }
});
