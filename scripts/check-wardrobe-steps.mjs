import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:1280,height:850}, reducedMotion:'reduce'});
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  await page.goto((process.env.BASE_URL ?? 'http://127.0.0.1:5173') + '/editor.html?welcome=1&lang=en');
  const planner = page.locator('.wp-planner');
  const click = selector => planner.locator(selector).click();
  const next = () => click('.xp-next');
  const back = () => click('.xp-back');
  async function check(step) {
    await page.locator('.wp-planner[data-step='+step+']').waitFor();
    for (const width of [1280,390]) {
      await page.setViewportSize({width,height:844});
      await page.evaluate(async () => {
        for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
      });
      if (process.env.PREVIEW_DIR) await page.screenshot({path:process.env.PREVIEW_DIR+'/wp-'+step+'-'+width+'.png'});
      assert.ok(await planner.locator('.wp-body').evaluate(el => el.scrollWidth <= el.clientWidth));
      const box = await planner.locator('.xp-next').boundingBox();
      assert.ok(box && box.y + box.height <= 844 && box.x + box.width <= width);
    }
    console.log(step, 'passed');
  }
  await page.locator('[data-start=plan]').click();
  await check('space');
  await click('[data-space=free]');
  const width = planner.locator('[data-axis=width]');
  await width.fill('220');
  await next();
  await check('things');
  await click('[data-persona=light]');
  const shirts = planner.locator('[data-thing=short] input');
  await shirts.fill('10');
  await back();
  assert.equal(await width.inputValue(),'220');
  await next();
  assert.equal(await shirts.inputValue(),'10');
  await next();
  await check('review');
  assert.equal(await page.evaluate(()=>window.__furnidrawEditor.scene().wardrobes.length),0);
  await page.keyboard.press('Shift+Tab');
  assert.ok(await planner.locator('[aria-label="Rotate right"]').evaluate(el => el.matches(':focus')));
  await page.keyboard.press('Enter');
  await back();
  assert.equal(await shirts.inputValue(),'10');
  await next();
  await planner.locator('.wp-result').waitFor();
  await next();
  await planner.waitFor({state:'hidden'});
  assert.equal(await page.locator('.fv-guide').count(), 0);
  assert.equal(await page.evaluate(()=>window.__furnidrawEditor.scene().wardrobes[0].state.w),220);
  assert.deepEqual(errors,[]);
  console.log('Back, preview isolation and direct studio handoff passed');
} finally { await browser.close(); }
