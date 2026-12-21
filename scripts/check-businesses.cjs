// Business studios by address (B35): verifies each fixture business on <id>.localhost:4173,
// suspended (503) and unknown (404) hosts, branding on first paint, first-visit unit/language,
// own material texture & handle picture, no Price tab or Make estimate card, browser draft persistence across reload,
// and the Size fields offering joinery's limits (B76). Cloud saving (B38): joinery agrees `account`, so it asks its
// Supabase project (answered here with an error, as check-design-workspace.cjs does), and `analytics`, so it sends its
// events to its own /api/analytics (answered here with 204; B90's server tags them with joinery); minimal agrees
// neither and asks nothing.
// Starts its own Vite dev server (scripts/vite-dev-server.mjs: no file watching) on BUSINESS_TEST_PORT, else 4173;
// a busy port fails. SHOTS=<dir> saves screenshots. BUSINESSES=minimal,joinery runs only those hosts' checks (closed, unknown,
// joinery, kitchen-studio, minimal); unset, all.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { selectFurniture } = require('./lib/select-furniture.cjs');

const port = Number(process.env.BUSINESS_TEST_PORT || '4173');
const shots = process.env.SHOTS;
const T = { timeout: 60000 };
const only = (process.env.BUSINESSES || '').split(',').map(name => name.trim()).filter(Boolean);
const runs = name => !only.length || only.includes(name);

if (shots) fs.mkdirSync(shots, { recursive: true });

(async () => {
  const { startDevServer } = await import('./vite-dev-server.mjs');
  const dev = await startDevServer({ port });
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
    // 1. Suspended business: closed.localhost -> 503 with its name and no FurniDraw branding
    if (runs('closed')) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      const response = await page.goto(`http://closed.localhost:${port}/`, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 503, 'closed.localhost must return 503');
      const body = await page.content();
      assert.match(body, /Closed Workshop is unavailable/);
      assert.doesNotMatch(body, /FurniDraw/i);
      await context.close();
    }

    // 2. Unknown host: unknown.localhost -> 404
    if (runs('unknown')) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      const response = await page.goto(`http://unknown.localhost:${port}/`, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 404, 'unknown.localhost must return 404');
      await context.close();
    }

    // 3. Joinery (Atelier du Bois): branding, mm + French, own oak texture, own handle picture,
    //    cloud saving asked for and analytics sent (B38), no Price tab, browser draft survives reload.
    if (runs('joinery')) {
      const context = await browser.newContext({ viewport: { width: 1365, height: 844 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const errors = [];
      const analyticsRequests = [];
      const supabaseRequests = [];
      page.on('pageerror', err => errors.push(err.message));
      // The Supabase project answers with an error, so the check runs without the network: browser drafts carry on.
      await context.route('https://*.supabase.co/**', route => {
        supabaseRequests.push(route.request().url());
        return route.fulfill({ status: 400, contentType: 'application/json', body: '{}' });
      });
      // Its events go to its own host, first-party; the endpoint answers 204 here so the check needs no database.
      await context.route(`http://joinery.localhost:${port}/api/analytics`, route => {
        analyticsRequests.push(route.request().url());
        return route.fulfill({ status: 204 });
      });

      const response = await page.goto(`http://joinery.localhost:${port}/?analytics=1`, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200, 'joinery.localhost must return 200');

      // Check HTML head before/at first paint: title, accent, icon
      const headInfo = await page.evaluate(() => ({
        title: document.title,
        acc: document.documentElement.style.getPropertyValue('--acc').trim(),
        icon: document.querySelector('link[rel="icon"]')?.getAttribute('href') ?? '',
      }));
      assert.equal(headInfo.title, 'Atelier du Bois');
      assert.equal(headInfo.acc, '#315d49');
      assert.equal(headInfo.icon, '/business-assets/studio/atelier-du-bois.png');

      // Wait for editor to mount
      await page.waitForFunction(() => Boolean(window.__furnidrawEditor), null, T);
      await page.waitForTimeout(400);

      // Verify French language, mm length unit, and accent inside shadow DOM
      const localeInfo = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        title: document.title,
        hostAcc: getComputedStyle(document.querySelector('#editor-root')).getPropertyValue('--acc').trim(),
      }));
      assert.equal(localeInfo.lang, 'fr', 'joinery must open in French on first visit');
      assert.equal(localeInfo.title, 'Atelier du Bois', 'document.title must stay the studio name after setLanguage');
      assert.equal(localeInfo.hostAcc, '#315d49', 'shadow host must carry the studio accent colour');

      // Open Menu -> verify dd-title, support email, and mm unit
      await page.locator('[data-editor-id="menu-btn"]').click(T);
      const menuTitle = await page.locator('[data-editor-id="menu"] .dd-title').innerText(T);
      assert.match(menuTitle, /Atelier du Bois/);
      assert.doesNotMatch(menuTitle, /FurniDraw/);
      const supportVisible = await page.locator('[data-editor-id="support-menu"]').isVisible();
      assert.equal(supportVisible, true, 'joinery support menu item must be visible');
      const supportText = await page.locator('[data-editor-id="support-menu"]').innerText(T);
      assert.match(supportText, /bonjour@atelier-du-bois\.example/);
      const activeUnit = await page.locator('[data-editor-id="menu"] [data-unit][aria-pressed="true"]').getAttribute('data-unit');
      assert.equal(activeUnit, 'mm', 'joinery must open in mm on first visit');
      if (shots) await page.screenshot({ path: path.join(shots, 'joinery-1-menu.png') });
      await page.locator('[data-editor-id="menu-btn"]').click(T);

      // Add a wardrobe via the Add button (which selects it in the contextual toolbar)
      const welcomeDismiss = page.locator('.xp-welcome button').last();
      if (await welcomeDismiss.isVisible().catch(() => false)) {
        await welcomeDismiss.click();
      }
      await page.locator('[data-editor-id="add-furniture-btn"]').first().click(T);
      await page.locator('[data-editor-id="pop2"].show').waitFor(T);
      const wardrobeCat = page.locator('[data-fc-category="wardrobe"]').first();
      await wardrobeCat.waitFor(T);
      await wardrobeCat.click(T);
      await page.locator('[data-add-shape="regular"]:visible').first().click(T);
      await page.waitForTimeout(600);
      assert.equal(await page.evaluate(() => window.__furnidrawEditor.scene().wardrobes.length), 1);

      // Check Finish panel: Atelier Oiled Oak with loaded texture
      const openAction = async action => {
        const direct = page.locator(`[data-action="${action}"]`).first();
        if (await direct.isVisible().catch(() => false)) {
          await direct.click(T);
        } else {
          await page.locator('[data-action="more"]').first().click(T);
          await page.locator(`[data-action="${action}"]`).first().click(T);
        }
      };

      await openAction('fronts');
      await page.waitForTimeout(300);
      const frontsSummary = page.locator('[data-decor-section="fronts"] summary');
      if (await frontsSummary.isVisible().catch(() => false)) await frontsSummary.click();
      await page.waitForTimeout(300);
      const oakSwatch = page.locator('[data-decor-zone="fronts"][data-decor-id="b:joinery:oak"]').first();
      await oakSwatch.waitFor(T);
      const oakTitle = (await oakSwatch.getAttribute('title')) || (await oakSwatch.innerText());
      assert.match(oakTitle, /Atelier Oiled Oak/);
      const oakTextureOk = await page.evaluate(async () => {
        const res = await fetch('/business-assets/textures/oak.webp');
        return res.ok && (await res.arrayBuffer()).byteLength > 0;
      });
      assert.equal(oakTextureOk, true, 'joinery oak texture must load from /business-assets/textures/oak.webp');
      if (shots) await page.screenshot({ path: path.join(shots, 'joinery-2-finish.png') });

      // Check Doors & handles panel: Atelier Oak Bar with picture loaded
      await openAction('handles');
      await page.waitForTimeout(400);
      await page.locator('.hp-tabs').getByRole('tab', { name: 'Handles' }).click(T);
      const oakBarCard = page.locator('[data-handle="b:joinery:oak-bar"], [data-hnd="b:joinery:oak-bar"], [data-handle-kind="b:joinery:oak-bar"]').first();
      await oakBarCard.waitFor(T);
      const oakBarImg = oakBarCard.locator('img').first();
      await oakBarImg.waitFor(T);
      const imgLoaded = await oakBarImg.evaluate(img => img.complete && img.naturalWidth > 0);
      assert.equal(imgLoaded, true, 'oak-bar handle picture must load');
      if (shots) await page.screenshot({ path: path.join(shots, 'joinery-3-handles.png') });

      // Check Design check panel: Price tab is ABSENT
      await page.locator('[data-editor-id="menu-btn"]').click(T);
      await page.locator('.insight-item').click(T);
      await page.locator('.insight.show').waitFor(T);
      assert.equal(await page.locator('.insight [data-tab="price"]').count(), 0, 'Price tab must be absent on business studio');
      assert.equal(await page.locator('.insight [data-tab="check"]').count(), 1, 'Check tab must be present');
      if (shots) await page.screenshot({ path: path.join(shots, 'joinery-4-insight.png') });

      // Reload: design must survive from browser draft
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__furnidrawEditor), null, T);
      await page.waitForTimeout(500);
      const countAfterReload = await page.evaluate(() => window.__furnidrawEditor.scene().wardrobes.length);
      assert.equal(countAfterReload, 1, 'design must survive reload from browser draft');

      // B76: the Size panel's fields offer joinery's limits, not the platform's: the wardrobe's carcass 19–22 mm;
      // a base unit's plinth 10–16 cm and front thickness 1.8–2.6 cm. The number field shows joinery's millimetres (its
      // attributes; its min and max properties read centimetres, length-inputs.ts); the slider works in centimetres.
      const ends = locator => locator.evaluate(input => {
        const range = input.closest('.size-control')?.querySelector('input[type="range"]');
        return { input: [input.getAttribute('min'), input.getAttribute('max')], ...(range ? { range: [range.min, range.max] } : {}) };
      });
      await selectFurniture(page);
      await openAction('resize');
      const carcass = page.locator('input[data-fixed-unit]:visible').first();
      await carcass.waitFor({ state: 'visible', ...T });
      assert.deepEqual(await ends(carcass), { input: ['19', '22'] }, 'joinery carcass field: 19–22 mm');
      // Close Size, then choose nothing (a tap on the floor beside the wardrobe), so Add furniture shows again.
      await page.keyboard.press('Escape');
      const view = await page.locator('[data-editor-id="view"]').boundingBox();
      await page.mouse.click(view.x + view.width * .1, view.y + view.height * .9);
      await page.waitForTimeout(300);
      await page.locator('[data-editor-id="add-furniture-btn"]').first().click(T);
      await page.locator('[data-editor-id="pop2"].show').waitFor(T);
      await page.locator('[data-fc-category="kitchen"]').first().click(T);
      await page.locator('[data-add-kitchen="base"]:visible').first().click(T);
      await page.waitForTimeout(600);
      assert.equal(await page.evaluate(() => window.__furnidrawEditor.scene().wardrobes.length), 2, 'a base unit added');
      await openAction('resize');
      const plinth = page.locator('[data-construction="plinthHeight"]');
      await plinth.waitFor({ state: 'visible', ...T });
      // B85: joinery's base units stand on Sockel 120 (heightMinMm 100, heightMaxMm 150), inside the studio's 10–16 cm.
      assert.deepEqual(await ends(plinth), { input: ['100', '150'], range: ['10', '15'] }, 'joinery plinth field: 10–15 cm on Sockel 120 (B85), shown in mm');
      assert.deepEqual(await ends(page.locator('[data-construction="frontThickness"]')), { input: ['18', '26'], range: ['1.8', '2.6'] },
        'joinery front thickness field: 1.8–2.6 cm, shown in mm');
      if (shots) await page.screenshot({ path: path.join(shots, 'joinery-5-kitchen-limits.png') });
      await page.keyboard.press('Escape');

      assert.ok(analyticsRequests.length > 0, 'joinery agrees analytics: its events go to its own /api/analytics (B38)');
      assert.ok(supabaseRequests.length > 0, 'joinery agrees account: cloud saving asks its Supabase project (B38)');
      assert.deepEqual(errors, [], `unexpected page errors on joinery: ${errors.join('; ')}`);
      await context.close();
    }

    // 4. Kitchen Studio: letter SVG icon, #b45309 accent, hidden support item
    if (runs('kitchen-studio')) {
      const context = await browser.newContext({ viewport: { width: 1365, height: 844 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));

      const response = await page.goto(`http://kitchen-studio.localhost:${port}/`, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      const head = await page.evaluate(() => ({
        title: document.title,
        acc: document.documentElement.style.getPropertyValue('--acc').trim(),
        icon: document.querySelector('link[rel="icon"]')?.getAttribute('href') ?? '',
      }));
      assert.equal(head.title, 'Nordic Kitchen Studio');
      assert.equal(head.acc, '#b45309');
      assert.ok(head.icon.startsWith('data:image/svg+xml,'), 'kitchen-studio must use letter SVG icon');

      await page.waitForFunction(() => Boolean(window.__furnidrawEditor), null, T);
      await page.locator('[data-editor-id="menu-btn"]').click(T);
      assert.match(await page.locator('[data-editor-id="menu"] .dd-title').innerText(T), /Nordic Kitchen Studio/);
      assert.equal(await page.locator('[data-editor-id="support-menu"]').isVisible(), false, 'support menu item must be hidden when no supportEmail');
      if (shots) await page.screenshot({ path: path.join(shots, 'kitchen-studio-1-menu.png') });
      assert.deepEqual(errors, [], `unexpected page errors on kitchen-studio: ${errors.join('; ')}`);
      await context.close();
    }

    // 5. Minimal Dressing (B81): the session starts in the walk-in with a hanging unit; a second from the Dressings tile;
    //    Make is ON for clients, verify Make's estimate card is ABSENT
    if (runs('minimal')) {
      const context = await browser.newContext({ viewport: { width: 1365, height: 844 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const errors = [];
      const cloudRequests = [];
      page.on('pageerror', err => errors.push(err.message));
      page.on('request', req => {
        const url = req.url();
        if (url.includes('supabase.co') || url.includes('/api/analytics')) cloudRequests.push(url);
      });

      const response = await page.goto(`http://minimal.localhost:${port}/`, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      await page.waitForFunction(() => Boolean(window.__furnidrawEditor), null, T);
      const room = () => page.evaluate(() => {
        const scene = window.__furnidrawEditor.scene();
        return { template: scene.studio?.template, pieces: scene.wardrobes.map(w => w.state.piecePreset ?? null) };
      });
      assert.deepEqual(await room(), { template: 'walk-in', pieces: ['dressing-hanging'] }, 'minimal starts in the walk-in with its first dressing');
      await page.locator('[data-editor-id="add-furniture-btn"]').first().click(T);
      await page.locator('[data-editor-id="pop2"].show').waitFor(T);
      const dressings = page.locator('[data-fc-category="dressings"]').first();
      await dressings.waitFor(T);
      assert.equal(await page.locator('[data-fc-category="wardrobe"]').count(), 0, 'dressings only: no Wardrobes tile');
      await dressings.click(T);
      await page.locator('[data-add-piece="dressing-hanging"]:visible').first().click(T);
      await page.waitForFunction(() => window.__furnidrawEditor.scene().wardrobes.length === 2, null, T);
      assert.deepEqual(await room(), { template: 'walk-in', pieces: ['dressing-hanging', 'dressing-hanging'] }, 'a second dressing in the room');
      await page.waitForTimeout(500);
      if (shots) await page.screenshot({ path: path.join(shots, 'minimal-0-walk-in.png') });
      // Open Make from toolbar/more menu, then open Parts panel
      const makeBtn = page.locator('[data-action="make"]').first();
      if (await makeBtn.isVisible().catch(() => false)) {
        await makeBtn.click(T);
      } else {
        await page.locator('[data-action="more"]').first().click(T);
        await page.locator('[data-action="make"]').first().click(T);
      }
      await page.locator('[data-action="make-parts"]').first().click(T);
      await page.locator('.make-panel.show').waitFor(T);
      assert.equal(await page.locator('.make-estimate').count(), 0, 'Make estimate card must be absent on business studio');
      if (shots) await page.screenshot({ path: path.join(shots, 'minimal-1-make.png') });
      assert.deepEqual(cloudRequests, [], `minimal agrees neither account nor analytics: ${cloudRequests.join(', ')}`);
      assert.deepEqual(errors, [], `unexpected page errors on minimal: ${errors.join('; ')}`);
      await context.close();
    }

    console.log(`Business studio Playwright checks passed (${only.length ? only.join(', ') : 'joinery, kitchen-studio, minimal, closed, unknown'}).`);
  } finally {
    await browser?.close();
    await dev.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
