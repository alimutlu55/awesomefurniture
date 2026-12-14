const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
(async () => {
  const browser = await chromium.launch({ headless:true });
  try {
    for (const width of [375,390,1440]) {
      const page = await browser.newPage({ viewport:{ width,height:width<500?844:900 }, hasTouch:width<500, isMobile:width<500, reducedMotion:'reduce' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(20000);
      await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      const spec = {specVersion:1,room:{width:320,depth:260,height:260},wardrobes:[]};
      const open = async () => {
        await page.goto(base+'/editor.html#spec='+encodeURIComponent(JSON.stringify(spec)));
        await page.locator('[data-editor-id="add-furniture-btn"]').first().click();
        await page.locator('[data-fc-category="wardrobe"]:visible').first().click();
        await page.getByRole('button',{name:'Regular',exact:true}).click();
        await page.locator('[data-action="more"]:visible').first().click();
        await page.locator('[data-action="fronts"]:visible').first().click();
        await page.waitForTimeout(900);
      };
      const el = s => page.locator('[data-editor-id="fins"] '+s).first();
      const shot = async name => {
        if (process.env.FINISH_OUTPUT) await page.screenshot({path:process.env.FINISH_OUTPUT+'-'+width+name+'.jpg',quality:90});
      };
      await open();
      await shot('open');
      assert.equal(await el('[aria-selected=true]').getAttribute('data-part'),'inside','Open cabinet must target visible boards');
      assert.equal(await page.locator('[data-editor-id="labels"]').first().isVisible(),false);
      const white = el('.mp-card[data-decor-id="egger-w1100-st9"]');
      await white.click();
      await page.waitForTimeout(550);
      assert.match(await el('[data-part="inside"]').innerText(),/Alpine White/i);
      await shot('white');
      await el('[data-save-finish="egger-w1100-st9"]').click();
      await el('[data-compare]').click();
      await el('.mp-card:not(.on)').click();
      assert.equal(await page.locator('.finish-pair [data-apply]').count(),2);
      assert.match(await el('[data-part="inside"]').innerText(),/Alpine White/i);
      await shot('compare');
      await el('.finish-pair [data-apply="1"]').click();
      assert.doesNotMatch(await el('[data-part="inside"]').innerText(),/Alpine White/i);
      await el('[data-shelf="saved"]').click();
      await white.click();
      await el('[data-whole]').click();
      await el('[data-shelf="recent"]').click();
      assert.equal(await el('.mp-card').getAttribute('data-decor-id'),'egger-w1100-st9');
      assert.equal(await el('[data-save-finish]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('[aria-label^="Add fitting to section"]:visible').count(),0);
      await shot('recent');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);
      assert.ok(await page.locator('[data-editor-id="labels"]').first().isVisible());
      assert.deepEqual(errors,[]);
      console.log('PASS',width);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
