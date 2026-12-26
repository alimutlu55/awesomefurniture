import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const url = (process.env.BASE_URL ?? 'http://127.0.0.1:5173') + '/editor.html?welcome=1&lang=en';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width:1280, height:850 } });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  const gallery = page.locator('.fv-gallery');
  await gallery.waitFor();
  const roomCanvas = page.locator('main > canvas[aria-label^="Wardrobe editor"]');
  assert.equal(await roomCanvas.evaluate(el => getComputedStyle(el).visibility), 'hidden');
  const choices = gallery.locator('.fv-option');
  assert.deepEqual(await choices.locator('b').allTextContents(), ['Sketch your own','Browse layouts','Plan my wardrobe']);
  for (const width of [1280,390,320]) {
    await page.setViewportSize({width,height:width === 320 ? 568 : 844});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const card = await gallery.boundingBox();
    assert.ok(card && Math.abs(card.x + card.width/2 - width/2) < 2 && card.y > 74);
    await page.getByRole('button',{name:'Add furniture',exact:true}).first().click({trial:true});
    assert.ok(await gallery.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight));
    if (process.env.PREVIEW_DIR) await page.screenshot({path: process.env.PREVIEW_DIR + '/choices-' + width + '.png'});
  }
  await gallery.locator('[data-start=plan]').click();
  await page.locator('.xp-welcome.show .xp-back').click();
  await gallery.locator('[data-start=layouts]').click();
  await gallery.locator('[data-start=choices]').click();
  await gallery.locator('[data-start=layouts]').click();
  for (const width of [1280,390,320]) {
    await page.setViewportSize({width,height:844});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const header = gallery.locator('header');
    for (const name of ['Sketch','Skip']) {
      const button = header.getByRole('button',{name,exact:true});
      const box = await button.boundingBox();
      assert.ok(box && box.x + box.width <= width && box.y < 80 && box.height >= 44, JSON.stringify({width,name,box}));
    }
    if (process.env.PREVIEW_DIR) await header.screenshot({path: process.env.PREVIEW_DIR + '/header-' + width + '.png'});
  }
  await page.setViewportSize({width:1280,height:850});
  const rooms = gallery.locator('nav button');
  let count = 0;
  for (const room of await rooms.all()) {
    await room.click();
    const images = gallery.locator('section img');
    await images.evaluateAll(nodes => Promise.all(nodes.map(img => img.decode())));
    count += await images.count();
  }
  assert.equal(count, 78);
  console.log('78 previews loaded.');
  await rooms.first().click();
  await gallery.locator('.fv-layouts button').nth(1).click();
  assert.equal(await gallery.locator('section button').count(), 1);
  await page.setViewportSize({width:390,height:844});
  await gallery.locator('section button').first().click();
  await gallery.waitFor({state:'detached'});
  await roomCanvas.waitFor({state:'visible'});
  assert.equal(await page.locator('.fv-guide').count(), 0);
  const heights = await page.evaluate(() => window.__furnidrawEditor.scene().wardrobes.map(w => w.state.h));
  assert.equal(heights.length, 15); // Includes the sink and hob.
  assert.ok(heights.includes(256) && heights.includes(114), 'Redesigned fridge tower and upper cabinets');
  if (process.env.PREVIEW_DIR) await page.screenshot({path: process.env.PREVIEW_DIR + '/room.jpg'});
  await page.getByRole('button',{name:'Add furniture',exact:true}).first().click({trial:true});
  console.log('Layout opens directly in the editable studio.');
  await page.goto(url);
  await gallery.locator('[data-start=sketch]').click();
  await page.locator('.sketch-sheet').waitFor();
  await page.goto(url);
  await gallery.waitFor();
  const furniture = () => page.evaluate(() => window.__furnidrawEditor.scene().wardrobes.map(w => w.state));
  const before = await furniture();
  await gallery.getByRole('button',{name:'Skip',exact:true}).click();
  await gallery.waitFor({state:'detached'});
  await roomCanvas.waitFor({state:"visible"});
  assert.deepEqual(await furniture(), before);
  await page.goto(url);
  await gallery.waitFor();
  await page.getByRole('button',{name:'Add furniture',exact:true}).first().click();
  const catalog = page.locator('.furniture-catalog:visible');
  await catalog.waitFor();
  assert.equal(await gallery.count(), 0);
  assert.deepEqual(await catalog.locator('[data-fc-room]').allTextContents(),
    ['All rooms','Bedroom','Living room','Hallway','Kitchen','Laundry','Dressing room']);
  assert.equal(await catalog.locator('.rail-cards').count(),0);
  assert.deepEqual(await catalog.locator('[data-fc-category]').evaluateAll(nodes=>nodes.map(n=>n.dataset.fcCategory)),
    ['wardrobe','chests','sideboards','shoe-cabinets','kitchen','laundry','dressings']);
  await catalog.locator('[data-fc-category=kitchen]').click();
  assert.equal(await page.locator('[data-fc-add=kitchen-oven-tower]:visible').count(),1);
  assert.deepEqual(errors,[]);
  console.log('Gallery, editable room, Skip and Add furniture passed.');
} finally { await browser.close(); }

const fallback = await chromium.launch({ args:['--disable-webgl'] });
try {
  const page = await fallback.newPage({viewport:{width:390,height:844}});
  await page.goto(url);
  await page.locator('.fv-gallery section button').first().click();
  assert.match(await page.locator('.fv-fallback a').getAttribute('href'), /kitchen-one-wall/);
  await page.locator('[data-back]').click();
  await page.locator('.fv-gallery section').waitFor();
  console.log('3D fallback passed.');
} finally { await fallback.close(); }
