const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [375, 1280]) {
      const touch = width < 900;
      const page = await browser.newPage({viewport:{width,height:812},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
      page.setDefaultTimeout(12000);
      await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      const open = async wardrobes => {
        const spec = {specVersion:1,room:{template:'bedroom'},wardrobes};
        await page.goto(base+'/editor.html#spec='+encodeURIComponent(JSON.stringify(spec)));
        await el('add-furniture-btn').waitFor();
      };
      const check = async name => {
        const cards = el('pop2').locator('.mobile-add-products button:visible');
        await cards.first().waitFor();
        const previews = cards.locator('img.picker-preview');
        assert.equal(await previews.count(),await cards.count(),name);
        await previews.evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
        await page.waitForTimeout(450);
        if(process.env.GALLERY_OUTPUT) await page.screenshot({path:process.env.GALLERY_OUTPUT+width+name+'.jpg',quality:92});
        console.log(width,name,await cards.count());
      };
      await open([{width:200,height:230,depth:60}]);
      const view = await el('view').boundingBox();
      await page.mouse.click(view.x+view.width/2,view.y+view.height*.45);
      await page.locator('.lbl.add:visible').first().click();
      await check('fittings');
      await el('pop2').locator('.mobile-add-products [data-m="drawer"]').click();
      assert.ok(await page.evaluate(()=>window.furnidraw.describe().wardrobes[0].sections.some(s=>s.fittings.some(f=>f.kind==='drawer'))));
      await page.goto('about:blank');
      await open([]);
      await page.locator('[data-view-mode="studio"]:visible').click();
      await el('toolbar').locator('[data-action="new"]:visible').click();
      for (const name of ['room','ceilings','fixtures','furnishings']) {
        await el('pop2').locator(`[data-category="${name}"]`).click();
        await check(name);
      }
      await el('px').click();
      await page.waitForTimeout(600);
      const room = await el('view').boundingBox();
      await page.mouse.click(room.x+room.width*.5,room.y+room.height*.49);
      await el('toolbar').locator('[data-action="new"]:visible').click();
      for (const name of ['utilities','openings']) {
        await el('pop2').locator(`[data-category="${name}"]`).click();
        await check(name);
      }
      await page.goto('about:blank');
      const { mountKitchen } = require('./lib/kitchen-fixture.cjs');
      const { at } = await mountKitchen(page,base,{unit:'base',preset:'base-empty'});
      const front = await at(30,40);
      await page.mouse.click(front.x,front.y);
      await page.locator('.lbl.add:visible').first().click();
      await check('kitchen');
      await page.close();
    }
  } finally { await browser.close(); }
})();
