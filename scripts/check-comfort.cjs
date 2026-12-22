// Real browser check: the comfort notes of Design check, each put right in one tap and taken back with one undo.
//   A wardrobe 250 cm high with a rail at 230 and a drawer at 216 to 238; a desk at 105 and at 60; a bench at 70; a kitchen
//   whose worktop is at 74. Then a ready-made kitchen for a person 150 and 190 cm tall: the offer over the toolbar never ends
//   in a refusal. "Heights checked for a person ... tall" opens the height in the menu.
//   At 1440×900 and once on a phone at 375×812. Pictures go to SHOTS (default: the system temp folder's comfort).
//   Run with Vite running (MOBILE_TEST_URL, default port 5173); CASES=desk-60,fit,phone runs only those.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const shots = process.env.SHOTS || path.join(require('node:os').tmpdir(), 'comfort');

const spec = parts => ({ specVersion: 1, room: { width: 420, depth: 360, height: 270 }, ...parts });
const wardrobe = spec({ wardrobes: [{ against: 1, from: 60, width: 180, height: 250, depth: 60, steps: [{ do: 'bays', count: 2 },
  { do: 'place-fitting', bay: 1, kind: 'short', from: 120.2, height: 106 }, { do: 'place-fitting', bay: 2, kind: 'drawer', from: 206.2, height: 22 }] }] });
const cases = [
  ['wardrobe', wardrobe, [['too high to see into', 'Lower the drawer'], ['out of reach', 'Lower the rail'], ['out of reach', 'Pull-down rail']]],
  ['desk-105', spec({ storage: [{ piece: 'desk', against: 1, height: 105 }] }), [['desk at 105 cm is too high', 'Set it to 75 cm']]],
  ['desk-60', spec({ storage: [{ piece: 'desk', against: 1, height: 60 }] }), [['desk at 60 cm is too low', 'Set it to 75 cm']]],
  ['bench-70', spec({ storage: [{ piece: 'storage-bench', against: 1, height: 70 }] }), [['seat at 70 cm is too high', 'Set it to 45 cm']]],
  ['kitchen-74', spec({ kitchen: [{ unit: 'base', height: 70 }, { unit: 'drawers', height: 70 }, { unit: 'upper' }, { unit: 'upper' }] }), [['worktop at 7', 'Set it to 97 cm']]],
];

async function open(browser, width, height) {
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: width < 600, locale: 'en-GB' })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(60000);
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  return { page, errors };
}
/** Opens a design by its link, as a person does. */
const build = async (page, design) => {
  await page.goto('about:blank');
  await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(design)));
  await page.waitForFunction(() => window.furnidraw?.describe?.()?.wardrobes?.length > 0);
  await page.locator('[data-editor-id="menu-btn"]').waitFor();
  await page.waitForTimeout(1500);
};
/** Taps a control by its event: a software-drawn view at twice the pixels is too slow for the mouse. */
const press = locator => locator.dispatchEvent('click');
const notes = page => page.locator('.insight .in-finding.advice').evaluateAll(all => all.map(li => ({ title: li.querySelector('b').textContent, buttons: [...li.querySelectorAll('button')].map(b => b.textContent) })));
const check = async page => { if (!await page.locator('.insight.show').count()) { await press(page.locator('[data-editor-id="menu-btn"]')); await press(page.locator('.insight-item')); } await page.waitForTimeout(500); };
const comfort = async page => (await notes(page)).filter(n => /too (high|low|narrow)|out of reach|knees/.test(n.title));
const undo = page => press(page.locator('[data-editor-id="undo2"]'));
/** The open panel checks the design again by itself, a moment after it has changed. */
const settles = async (page, wanted) => {
  for (let tries = 0; tries < 40; tries++) {
    const now = await comfort(page);
    if (wanted(now)) return now;
    await page.waitForTimeout(250);
  }
  return comfort(page);
};

const only = process.env.CASES?.split(',');
const runs = name => !only || only.includes(name);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  try {
    const { page, errors } = await open(browser, 1440, 900);
    for (const [name, design, fixes] of cases.filter(([name]) => runs(name))) {
      await build(page, design);
      await check(page);
      const before = await comfort(page);
      console.log(name, JSON.stringify(before));
      await page.screenshot({ path: path.join(shots, name + '-before.png') });
      for (const [words, label] of fixes) {
        const card = page.locator('.insight .in-finding').filter({ hasText: words }).filter({ has: page.getByRole('button', { name: label, exact: true }) });
        assert.equal(await card.count(), 1, `${name}: "${label}" is offered`);
        const title = await card.locator('b').textContent();
        await press(card.getByRole('button', { name: label, exact: true }));
        const after = await settles(page, now => !now.some(n => n.title === title));
        assert.ok(!after.some(n => n.title === title), `${name}: "${label}" puts it right`);
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(shots, `${name}-${label.toLowerCase().replaceAll(' ', '-')}.png`) });
        await undo(page);
        assert.deepEqual(await settles(page, now => JSON.stringify(now) === JSON.stringify(before)), before, `${name}: one undo takes "${label}" back`);
      }
    }
    if (runs('fit')) {
      // For whom: the line opens the height in the menu, ready to be set.
      await build(page, cases[1][1]); await check(page);
      assert.equal(await page.locator('.in-person span').textContent(), 'Heights checked for a person 170 cm tall');
      await press(page.locator('[data-person]'));
      await page.waitForTimeout(400);
      assert.ok(await page.locator('.reach-menu-row').filter({ hasText: 'Your height' }).isVisible(), 'the height is shown');
      await page.screenshot({ path: path.join(shots, 'height-setting.png') });
      // A ready-made kitchen for someone short and someone tall: taken in one tap, never refused.
      for (const [tall, to] of [[150, 88], [190, 104]]) {
        await build(page, spec({ sets: [{ set: 'kitchen-l', against: 1, from: 0 }] }));
        if (!await page.locator('.reach-menu-row').first().isVisible()) await press(page.locator('[data-editor-id="menu-btn"]'));
        const row = page.locator('.reach-menu-row').filter({ hasText: 'Your height' });
        await press(row.getByRole('switch'));
        await row.locator('input').fill(String(tall)); await row.locator('input').press('Enter');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(900);
        const offer = page.getByRole('button', { name: `Set the worktop to ${to} cm` });
        assert.ok(await offer.count(), `for ${tall}: the worktop is offered at ${to}`);
        await page.screenshot({ path: path.join(shots, `kitchen-for-${tall}.png`) });
        await press(offer.first());
        assert.equal(await page.locator('.edit-notice').textContent(), `Set to ${to} cm.`, `for ${tall}: done`);
      }
    }
    assert.deepEqual(errors, []);
    if (!runs('phone')) return;
    const phone = await open(browser, 375, 812);
    await build(phone.page, wardrobe);
    await check(phone.page);
    await phone.page.screenshot({ path: path.join(shots, 'phone-wardrobe.png') });
    assert.deepEqual(phone.errors, []);
    console.log('Comfort notes: each put right in one tap and taken back with one undo.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
