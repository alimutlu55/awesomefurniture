// Real browser check: who uses a piece, and a comfort note offered where it happens.
//   A wardrobe with its rail at 180 said to be a child's (Size, "Used by"): offered over the toolbar and noted in Design check;
//   a desk said to be a child's: its height offered in Size, taken in one tap, taken back with one undo; both kept when the
//   page is opened again. A wardrobe and a desk for someone seated. A drawer dragged high up: offered its way down once the
//   mouse lets go, and not again once closed. Several picked pieces given a user together. German at phone size.
//   Pictures go to SHOTS (default: the system temp folder's piece-user). Run with Vite running (MOBILE_TEST_URL, default port
//   5173); CASES=child,desk runs only those, SCALE=1 draws at half the pixels, which is much quicker.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const shots = process.env.SHOTS || path.join(require('node:os').tmpdir(), 'piece-user');
const only = process.env.CASES?.split(','), runs = name => !only || only.includes(name);

const spec = parts => ({ specVersion: 1, room: { width: 420, depth: 360, height: 270 }, ...parts });
const fitted = (height, ...fittings) => spec({ wardrobes: [{ against: 1, from: 140, width: 100, height, depth: 60, steps: [{ do: 'bays', count: 1 },
  ...fittings.map(([kind, from, high]) => ({ do: 'place-fitting', bay: 1, kind, from, height: high }))] }] });
const hanging = fitted(210, ['short', 90, 90]), desk = spec({ storage: [{ piece: 'desk', against: 1, from: 120 }] });

async function open(browser, width, height, locale = 'en-GB') {
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.SCALE || 2), hasTouch: width < 600, locale, reducedMotion: 'reduce' })).newPage();
  page.on('pageerror', e => { throw e; });
  page.setDefaultTimeout(60000);
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  return page;
}
/** Opens a design by its link, as a person does, and taps its piece. */
const build = async (page, design, height = 20) => {
  await page.goto('about:blank');
  await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(design)));
  await page.waitForFunction(() => window.furnidraw?.describe?.()?.wardrobes?.length > 0);
  await page.locator('[data-editor-id="menu-btn"]').waitFor();
  // The camera as it draws, to find where the piece is on the screen.
  await page.evaluate(async () => {
    const THREE = await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name), update = THREE.Camera.prototype.updateMatrixWorld;
    THREE.Camera.prototype.updateMatrixWorld = function (force) { if (this.isPerspectiveCamera) window.checkCamera = this; return update.call(this, force); };
    window.checkThree = THREE;
  });
  await page.waitForTimeout(1500);
  await page.mouse.move(5, 300); await page.setViewportSize({ width: page.viewportSize().width, height: page.viewportSize().height - 1 });
  await page.waitForFunction(() => window.checkCamera); await page.waitForTimeout(500);
  await tap(page, height, 30);
  await page.locator('[data-editor-id="toolbar"] [data-action="resize"]').first().waitFor({ state: 'attached' });
};
/** Where a height of the piece's front is on the screen, `across` cm right of its middle. */
const at = (page, height, across = 0, piece = 0) => page.evaluate(({ height, across, piece }) => {
  const w = window.furnidraw.describe().wardrobes[piece], turn = w.turn * Math.PI / 180, { checkCamera: camera, checkThree: THREE } = window;
  const p = new THREE.Vector3(w.x + Math.sin(turn) * w.depth / 2 + Math.cos(turn) * across, height, w.z + Math.cos(turn) * w.depth / 2 - Math.sin(turn) * across).project(camera);
  const all = root => [...root.querySelectorAll('*')].flatMap(e => [...e.tagName === 'CANVAS' ? [e] : [], ...e.shadowRoot ? all(e.shadowRoot) : []]);
  const r = all(document).sort((a, b) => b.clientWidth - a.clientWidth)[0].getBoundingClientRect();
  return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
}, { height, across, piece });
const tap = async (page, height, across, piece) => { const spot = await at(page, height, across, piece); await (page.viewportSize().width < 600 ? page.touchscreen.tap(spot.x, spot.y) : page.mouse.click(spot.x, spot.y)); await page.waitForTimeout(900); };
/** Taps a control by its event: a software-drawn view at twice the pixels is too slow for the mouse. */
const press = locator => locator.dispatchEvent('click');
// On the bar, or in the drawer More opens over it.
const tool = (page, key) => press(page.locator(`[data-action="${key}"]:visible`).first());
const pieces = page => page.evaluate(() => window.furnidraw.describe().wardrobes.map(w => ({ usedBy: w.usedBy, height: w.height, fittings: w.sections.flatMap(s => s.fittings) })));
const user = (page, key) => press(page.locator(`[data-piece-user="${key}"]`));
const close = page => page.keyboard.press('Escape');
/** The line over the toolbar: what it says and its button; null where none is shown. */
const shown = page => page.locator('.contextual-suggestion').evaluate(e => e.hidden || !e.checkVisibility() ? null : [e.querySelector('.pp-count').textContent, e.querySelector('.pp-apply').textContent]);
/** The same, once an edit has settled. */
const offer = async page => { await page.waitForTimeout(1200); return shown(page); };
const picture = (page, name) => page.screenshot({ path: path.join(shots, name + '.png') });

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  try {
    const page = await open(browser, 1440, 900);
    if (runs('child')) {
      await build(page, hanging);
      const before = await offer(page);
      assert.ok(!before || !/reach/.test(before[0]), 'nothing is uncomfortable for an adult');
      await tool(page, 'resize'); await user(page, 'child');
      assert.equal(await page.locator('#piece-user-height, [data-editor-id="piece-user-height"]').inputValue(), '120');
      await page.waitForTimeout(700); await picture(page, 'child-size-panel');
      await close(page);
      const said = await offer(page);
      console.log('child', JSON.stringify(said));
      assert.equal(said?.[0], 'The rail is out of reach.');
      await picture(page, 'child-offer');
      await press(page.locator('[data-editor-id="menu-btn"]')); await press(page.locator('.insight-item')); await page.waitForTimeout(900);
      const note = page.locator('.insight .in-finding').filter({ hasText: 'out of reach' });
      assert.match(await note.textContent(), /for a child 120 cm tall/);
      await picture(page, 'child-design-check');
      await press(note.getByRole('button').first());
      await page.waitForTimeout(1500);
      assert.equal(await note.count(), 0, 'one tap puts it right');
      await page.reload(); await page.waitForFunction(() => window.furnidraw?.describe?.()?.wardrobes?.length > 0);
      assert.deepEqual((await pieces(page))[0].usedBy, { key: 'child', height: 120 }, 'kept when the page is opened again');
      assert.ok(!/reach|high/.test((await offer(page))?.[0] ?? ''), 'opened, nothing is offered');
    }
    if (runs('desk')) {
      await build(page, desk);
      await tool(page, 'resize'); await user(page, 'child'); await page.waitForTimeout(700);
      assert.equal(await page.locator('.piece-user-note').textContent(), 'Now at 75 cm. For a child 120 cm tall:');
      assert.equal((await pieces(page))[0].height, 75, 'nothing changes size by itself');
      await picture(page, 'desk-size-panel');
      await close(page);
      assert.deepEqual(await offer(page), ['Now at 75 cm. For a child 120 cm tall:', 'Set the desk to 53 cm']);
      await picture(page, 'desk-offer');
      await press(page.locator('[data-suggestion-take]')); await page.waitForTimeout(1200);
      assert.equal((await pieces(page))[0].height, 53);
      await picture(page, 'desk-at-53');
      await press(page.locator('[data-editor-id="undo2"]')); await page.waitForTimeout(600);
      assert.deepEqual((await pieces(page)).map(p => [p.height, p.usedBy.key]), [[75, 'child']], 'one undo takes it back');
    }
    if (runs('seated')) {
      await build(page, hanging);
      await tool(page, 'resize'); await user(page, 'seated'); await close(page);
      const said = await offer(page);
      console.log('seated', JSON.stringify(said));
      assert.equal(said?.[0], 'The rail is out of reach.');
      await picture(page, 'seated-wardrobe');
      await build(page, desk);
      await tool(page, 'resize'); await user(page, 'seated'); await close(page);
      assert.deepEqual(await offer(page), ['The knee space is too narrow.', 'Make it 76 cm wide']);
      await press(page.locator('[data-suggestion-take]')); await page.waitForTimeout(1000);
      await picture(page, 'seated-desk');
    }
    if (runs('drag')) {
      await build(page, fitted(250, ['drawer', 60, 22]));
      const drag = async (from, to) => {
        await page.mouse.move(1, 1); await page.waitForTimeout(300);
        const a = await at(page, from), b = await at(page, to);
        await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 12 });
        await page.waitForTimeout(900);
        assert.ok(!/drawer/.test((await shown(page))?.[0] ?? ''), 'nothing is said while it is dragged');
        await page.mouse.up();
      };
      const drawer = async () => (await pieces(page))[0].fittings[0], first = await drawer();
      const middle = f => f.from + f.height / 2;
      // The first press chooses the drawer; then it is dragged.
      await tap(page, middle(first) + 8);
      await drag(middle(first) + 8, 200);
      const high = await drawer(), said = await offer(page);
      console.log('drag', JSON.stringify([first, high, said]));
      assert.ok(high.from > 150, 'the drawer went up');
      assert.deepEqual(said, ['The drawer is too high to see into.', 'Lower it']);
      await picture(page, 'drawer-dragged');
      await press(page.locator('[data-suggestion-close]'));
      await drag(middle(high) + 8, 110); await offer(page);
      const back = await drawer(); await drag(middle(back) + 8, 205);
      assert.ok((await drawer()).from > 150);
      assert.ok(!/drawer/.test((await offer(page))?.[0] ?? ''), 'closed once, it is not said again');
    }
    if (runs('several')) {
      await build(page, spec({ storage: [{ piece: 'desk', against: 1, from: 20 }, { piece: 'chest', against: 1, from: 260 }] }));
      await tool(page, 'more'); await page.waitForTimeout(500); await tool(page, 'select-several'); await page.waitForTimeout(700);
      const picked = () => page.locator('[data-editor-id="toolbar"]').getAttribute('data-context');
      await tap(page, 20, 30, 1);
      assert.equal(await picked(), 'several');
      await tool(page, 'all-user'); await page.waitForTimeout(500); await user(page, 'child'); await page.waitForTimeout(700);
      await picture(page, 'several-used-by');
      assert.deepEqual((await pieces(page)).map(p => p.usedBy?.key), ['child', 'child'], 'both picked pieces are the child\'s');
      await press(page.locator('[data-editor-id="undo2"]')); await page.waitForTimeout(600);
      assert.deepEqual((await pieces(page)).map(p => p.usedBy), [undefined, undefined], 'one undo takes both back');
    }
    if (runs('phone')) {
      const phone = await open(browser, 375, 812, 'de-DE');
      await build(phone, desk);
      await tool(phone, 'resize'); await user(phone, 'child'); await phone.waitForTimeout(900);
      await phone.locator('#piece-user, [data-editor-id="piece-user"]').first().scrollIntoViewIfNeeded(); await phone.waitForTimeout(400);
      await picture(phone, 'phone-size-panel-german');
      await close(phone); console.log('phone', JSON.stringify(await offer(phone)));
      await picture(phone, 'phone-offer-german');
    }
    console.log('Who uses a piece: set, offered, noted, kept and taken back.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
