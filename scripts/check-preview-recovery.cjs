const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';

(async () => {
  for (const [engine,width,height] of [[webkit,375,812],[chromium,1440,900]]) {
    const browser = await engine.launch();
    try {
      const touch = width === 375;
      const page = await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
      page.setDefaultTimeout(15000);
      const errors = [], requests = {corner:0,alcove:0};
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type()==='error') console.log(m.text().slice(0,120)); });
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        const key = url.pathname.match(/\/picker\/plan-(corner|alcove)\.webp$/)?.[1];
        if (key && (++requests[key] === 1 || key === 'alcove')) return route.fulfill({status:500,body:''});
        return route.continue();
      });
      const spec = {specVersion:1,room:{template:'bedroom'},wardrobes:[]};
      await page.goto(base+'/editor.html#spec='+encodeURIComponent(JSON.stringify(spec)));
      const press = locator => touch ? locator.tap() : locator.click();
      await press(page.locator('[data-view-mode="studio"]:visible'));
      await press(page.locator('[data-editor-id="toolbar"] [data-action="new"]:visible'));
      const card = key => page.locator('.mobile-add-products [data-studio="'+key+'"]');
      await card('corner').scrollIntoViewIfNeeded();
      await card('alcove').scrollIntoViewIfNeeded();
      await page.waitForTimeout(1000);
      await page.screenshot({path:'/private/tmp/preview-recovery-'+width+'.jpg',quality:92});
      assert.ok(await card('corner').locator('img').evaluate(img=>img.complete && img.naturalWidth>0),'Corner room must recover after HTTP 500');
      assert.equal(await card('alcove').locator('svg').count(),1,'Persistent failure shows the plan');
      assert.deepEqual(requests,{corner:2,alcove:2});
      assert.deepEqual(errors,[]);
      console.log('PASS',width);
    } finally { await browser.close(); }
  }
})();
