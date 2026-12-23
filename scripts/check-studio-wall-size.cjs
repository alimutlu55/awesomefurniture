// A wall's Size, at 375 px with touch and 1440 px with the mouse: its first field is its Length, which moves the wall in the
// plan; Height sets it; a refused length says why; a picked edge's Length shapes that edge only, and tapping an edge
// never lands on the + Step pill that shows for it.
// Run with node --import tsx scripts/check-studio-wall-size.cjs (Vite on WALL_SIZE_URL, default port 5173).
const assert = require('node:assert/strict');
const { deflateRawSync } = require('node:zlib');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { buildFromSpec } = require('../src/spec/application/build-from-spec.ts');
const { specOffer } = require('../src/spec/application/spec-offer.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { createProjectCodec } = require('../src/saving/infrastructure/serialization/project-codec.ts');
const { platformStudio } = require('../src/catalogue/domain/studio-context.ts');
const base = process.env.WALL_SIZE_URL || 'http://127.0.0.1:5173';
const shots = process.env.SHOT || require('node:path').join(__dirname, '../docs/verification/studio-wall-size');
const built = buildFromSpec({ specVersion: 1, room: { width: 400, depth: 300 }, wardrobes: [{ against: 1, width: 108, height: 200, autoDesign: false }] },
  'wall-size', { offer: specOffer(platformCatalog()) });
assert.ok(built.ok);
const packed = deflateRawSync(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(built.project)).toString('base64url');

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const size of [{ width: 375, height: 812, touch: true }, { width: 1440, height: 900, touch: false }]) {
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch });
  const press = locator => size.touch ? locator.tap() : locator.click();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, body: '{}' }));
  await page.goto(base + '/editor.html#design=' + packed);
  await page.locator('button[data-view-mode="studio"]').click();
  await page.locator('[data-studio-format="2d"]').click();
  await page.waitForTimeout(400);
  const wallFace = page.locator('.sp2d-wall-face').nth(1);
  const id = await wallFace.getAttribute('data-wall-id');
  await (size.touch ? wallFace.tap({ force: true }) : wallFace.click({ force: true }));
  await page.waitForTimeout(300);
  await press(page.locator('[data-editor-id="toolbar"] [data-action="wall-size"]'));
  await page.waitForTimeout(400);
  const fields = () => page.locator('.surface-shape-field').evaluateAll(ls => Object.fromEntries(ls.map(l => [l.querySelector('input').dataset.shapeField, +l.querySelector('input').value])));
  const labels = () => page.locator('.surface-shape-field span:first-child').allTextContents();
  const plan = () => page.locator('.sp2d-wall-face[data-wall-id="' + id + '"]').evaluate(l => Math.hypot(l.x2.baseVal.value - l.x1.baseVal.value, l.y2.baseVal.value - l.y1.baseVal.value));
  const type = async (key, value) => { const input = page.locator('[data-shape-field="' + key + '"]'); await press(input); await input.fill(String(value)); await input.press('Enter'); await page.waitForTimeout(400); };
  const before = await fields(), names = await labels(), planBefore = await plan();
  console.log('fields', names, before);
  assert.equal(names[0], 'Length', 'the first size of a wall is its length');
  assert.ok(!('width' in before), 'no Width that only cuts the wall within its face');
  assert.equal(before.length, 300);
  await type('length', 250);
  const after = await fields(), planAfter = await plan();
  assert.equal(after.length, 250, 'the field reads the new length');
  assert.ok(Math.abs(planAfter / planBefore - 250 / 300) < .03, `the plan draws the wall shorter (${planBefore.toFixed(1)} -> ${planAfter.toFixed(1)})`);
  await type('height', 240);
  assert.equal((await fields()).height, 240);
  await page.screenshot({ path: shots + '-' + size.width + '-2d.png' });
  // On a desktop the open Size panel lies over the 2D | 3D switch (a layout gap of its own): pressed directly.
  const format = view => page.locator('[data-studio-format="' + view + '"]').evaluate(b => b.click());
  await format('3d');
  await page.waitForTimeout(600);
  await page.screenshot({ path: shots + '-' + size.width + '-3d.png' });
  await type('length', 5);
  assert.match(await page.locator('.edit-notice, [role="status"]').allTextContents().then(t => t.join(' ')), /long/, 'a refused length says why');
  assert.equal((await fields()).length, 250, 'and keeps the length it had');
  // A picked edge's Length is the edge's: the right side made 200 high leaves the wall 250 long.
  await format('2d'); await page.waitForTimeout(300);
  const edge = await page.locator('.surface-shape .shape-edge').evaluateAll(es => es.map(e => {
    const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, upright: b.width < 4 };
  }).filter(e => e.upright).sort((a, b) => b.x - a.x)[0]);
  await (size.touch ? page.touchscreen.tap(edge.x, edge.y) : page.mouse.click(edge.x, edge.y)); await page.waitForTimeout(300);
  await page.screenshot({ path: shots + '-' + size.width + '-edge.png' });
  assert.equal((await fields()).length, 240, 'the picked side is 240 high');
  const planBeforeEdge = await plan();
  await type('length', 200);
  assert.ok(Math.abs(await plan() - planBeforeEdge) < .5, 'the wall keeps its length');
  assert.equal((await fields()).length, 200, 'the side is now 200');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(`Wall Size at ${size.width} px: Length moves the wall in the plan, Height sets it, a refused length says why, a picked edge's Length and a tap on it leave the wall as it was.`);
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
