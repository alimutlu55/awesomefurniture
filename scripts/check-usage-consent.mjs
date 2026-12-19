// The usage data question in the running editor, on a computer and a phone: when it appears, that Accept and Reject weigh the same,
// and that a session id exists only after a yes. It starts its own dev server; nothing reaches Supabase or the analytics.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startDevServer } from './vite-dev-server.mjs';

const output = process.env.USAGE_CONSENT_OUTPUT;
if (output) await mkdir(output, { recursive: true });
const dev = await startDevServer(), base = `http://localhost:${dev.port}`;
const browser = await chromium.launch();

async function open(width, query = '', locale = 'en-US', path = '/editor/?starter=kitchen') {
  const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 600, reducedMotion: 'reduce', locale });
  await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await context.route('https://*.supabase.co/**', route => route.fulfill({ status: 400, json: {} }));
  await context.route('**/api/credits', route => route.fulfill({ status: 503, json: { error: { code: 'CREDITS_UNAVAILABLE' } } }));
  const events = [], errors = [];
  await context.route('**/api/analytics', route => { events.push(...route.request().postDataJSON().events); return route.fulfill({ status: 204 }); });
  const page = await context.newPage();
  page.setDefaultTimeout(40000);
  page.on('pageerror', error => errors.push(error.message));
  const card = page.locator('.usage-banner');
  const ready = () => page.waitForFunction(() => window.__furnidrawEditor);
  await page.goto(base + path + query); await ready();
  return {
    page, card, events, errors, context, ready,
    /** Adds a kitchen unit as a person does, and closes the panel it came from. */
    async work() {
      await page.locator('[data-editor-id="add-furniture-btn"]').click();
      await page.locator('[data-fc-category="kitchen"]:visible').click();
      await page.locator('[data-catalog-key="kitchen-base"]:visible').click();
      await page.waitForFunction(() => window.__furnidrawEditor.scene().wardrobes.length === 2);
      if (await page.locator('.adding').count()) await page.keyboard.press('Escape');
    },
    menu: async () => { await page.locator('[data-editor-id="menu-btn"]').click(); return page.locator('.usage-menu'); },
    kept: () => page.evaluate(() => ({ choice: JSON.parse(localStorage.getItem('furnidraw.usage-consent'))?.choice, session: sessionStorage.getItem('furnidraw.usage-session') })),
    /** The first event of this name after the first `from` ones, once it has been sent; a batch leaves every five seconds. */
    async sent(name, from = 0) {
      const find = () => events.slice(from).find(e => e.event === name), until = Date.now() + 20000;
      while (!find()) { assert.ok(Date.now() < until, `${name} was not sent`); await page.waitForTimeout(100); }
      return find();
    },
  };
}

try {
  for (const width of [1365, 390]) {
    const e = await open(width);
    await e.card.waitFor();
    if (output) await e.page.screenshot({ path: `${output}/open-${width}.png` });
    await e.work(); assert.equal(await e.card.count(), 1, 'it stays until it is answered, and the editor works meanwhile');
    assert.equal((await e.kept()).session, null, 'no session before an answer');
    const [no, yes] = await Promise.all(['Reject', 'Accept'].map(async name => {
      const button = e.card.getByRole('button', { name, exact: true });
      return { box: await button.boundingBox(), style: await button.evaluate(el => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, s.border, s.fontWeight, s.fontSize]; }) };
    }));
    assert.deepEqual(no.style, yes.style, 'Reject and Accept look the same');
    assert.ok(Math.abs(no.box.width - yes.box.width) < 1 && no.box.height === yes.box.height && no.box.height >= 44);
    if (output) await e.page.screenshot({ path: `${output}/card-${width}.png` });
    const box = await e.card.boundingBox(), bar = await e.page.locator('[data-editor-id="toolbar"]').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0, 'the card is whole on the screen');
    assert.ok(box.y + box.height <= bar.y || bar.y + bar.height <= box.y || bar.x + bar.width <= box.x || box.x + box.width <= bar.x, 'the card leaves the toolbar free');

    await e.card.getByRole('button', { name: 'Accept', exact: true }).click();
    const agreed = await e.sent('usage_consent_changed');
    assert.ok(agreed.sessionId); assert.deepEqual(agreed.properties, { choice: 'yes', from: 'banner', worked: true, text_version: 1 });
    assert.ok(e.events.filter(x => x !== agreed && x.event !== 'usage_consent_changed' && x.occurredAt < agreed.occurredAt).every(x => !x.sessionId), 'nothing before the yes is in a session');

    await e.page.reload(); await e.ready();
    let item = await e.menu();
    assert.equal(await item.getAttribute('aria-checked'), 'true');
    if (output) await e.page.screenshot({ path: `${output}/menu-${width}.png` });
    const before = e.events.length;
    await item.click();
    await e.page.getByText('Usage data is off.', { exact: true }).waitFor();
    assert.deepEqual(await e.kept(), { choice: 'no', session: null });
    assert.equal((await e.sent('usage_consent_changed', before)).sessionId, undefined);

    item = await e.menu(); assert.equal(await item.getAttribute('aria-checked'), 'false');
    await item.click(); await e.card.waitFor();
    assert.equal((await e.kept()).session, null, 'turning it on asks first');
    await e.card.getByRole('button', { name: 'Reject', exact: true }).click(); await e.card.waitFor({ state: 'detached' });
    assert.equal((await e.kept()).choice, 'no');
    assert.deepEqual(e.errors, []); await e.context.close();
    console.log(`ok ${width}px: asked on opening, accepted, reload, off, asked again from the menu, rejected`);
  }
  const quiet = await open(1365, '&consent=0');
  assert.equal(await (await quiet.menu()).count(), 0, 'no switch where the question may not be asked');
  await quiet.context.close();
  // A first visit opens on the gallery: the banner is there too.
  for (const width of [1365, 390]) {
    const first = await open(width, '', 'en-US', '/editor/');
    await first.card.waitFor(); if (output) { await first.page.waitForTimeout(1500); await first.page.screenshot({ path: `${output}/first-${width}.png` }); }
    await first.card.getByRole('button', { name: 'Reject', exact: true }).click(); await first.card.waitFor({ state: 'detached' }); await first.context.close();
  }
  const turkish = await open(390, '', 'tr-TR');
  await turkish.card.waitFor();
  await turkish.card.getByRole('button', { name: 'Kabul et', exact: true }).waitFor();
  if (output) await turkish.page.screenshot({ path: `${output}/card-tr.png` });
  await turkish.context.close();
  console.log('ok not asked with ?consent=0; translated');
} finally { await browser.close(); await dev.close(); }
