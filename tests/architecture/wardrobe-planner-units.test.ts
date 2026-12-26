// The size fields of the home page's drawing, in centimetres and in inches: a field keeps the page's own word for its size,
// and a size that cannot be is told in the page's language with the limits and the unit chosen.
import { page } from '../helpers/browser-page';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';
import { renderMarketing } from '../../scripts/marketing-site';
import { homePath, languages } from '../../src/website/presentation/translations';
import { homeCopy } from '../../src/website/presentation/home-copy';
import { createWardrobePlanner } from '../../src/website/presentation/wardrobe-planner';

const template = readFileSync('index.html', 'utf8');

function visit(lang: string, t: TestContext) {
  const { document } = page.window, holder = document.createElement('div');
  holder.innerHTML = /<section class="hero"[\s\S]*?<\/section>/.exec(renderMarketing(template, homePath(lang)))![0];
  // happy-dom 21 counts steps of 0.1 without rounding, so 240 would be no whole number of them from 20; a browser rounds.
  for (const input of holder.querySelectorAll('input')) input.step = 'any';
  document.documentElement.lang = lang;
  document.body.replaceChildren(holder);
  t.after(() => { holder.remove(); });
  createWardrobePlanner({ studioCtx }).mountWardrobePlanner(holder.querySelector('[data-wardrobe-planner]')!);
  const field = (name: string) => holder.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  return {
    field, said: () => holder.querySelector('.wardrobe-planner-status')!.textContent,
    unit: (unit: string) => { holder.querySelector<HTMLElement>(`[data-unit-choice="${unit}"]`)!.click(); },
    async type(name: string, value: string) {
      field(name).value = value;
      field(name).dispatchEvent(new page.window.Event('input', { bubbles: true }));
      await page.pause();
    },
  };
}

for (const { lang } of languages) {
  test(`${lang}: a size's name, its limits and its unit, in centimetres and in inches`, async t => {
    const on = visit(lang, t), { height, invalid, hint } = homeCopy(lang).studio;
    const wrong = (min: string, max: string, unit: string) =>
      invalid.replace('{name}', height.toLowerCase()).replace('{min}', min).replace('{max}', max).replace('{unit}', unit);
    assert.ok(['{name}', '{min}', '{max}', '{unit}'].every(gap => invalid.includes(gap)), 'every part is filled in, none patched');
    assert.equal(on.field('h').getAttribute('aria-label'), `${height} (cm)`);
    await on.type('h', '900');
    assert.equal(on.said(), wrong('40', '300', 'cm'));
    await on.type('h', '240');
    on.unit('in');
    assert.deepEqual([on.field('h').value, on.field('h').min, on.field('h').max], ['94.5', '15.7', '118.1']);
    assert.equal(on.field('h').getAttribute('aria-label'), `${height} (in)`);
    await on.type('h', '900');
    assert.equal(on.said(), wrong('15.7', '118.1', 'in'));
    await on.type('h', '94.5');
    assert.equal(on.said(), hint);
    on.unit('cm');
    assert.equal(on.field('h').value, '240');
  });
}

test('a size typed finer than a field shows is rounded once', async t => {
  const on = visit('en', t);
  on.unit('in');
  await on.type('h', '71.24');
  on.unit('cm');
  assert.equal(on.field('h').value, '180.9', '180.9496 cm');
});
