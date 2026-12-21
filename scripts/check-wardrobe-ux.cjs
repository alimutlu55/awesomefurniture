const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const shots = process.env.SHOT_DIR || '/tmp';
const offline = page => page.route('**/*',r=>r.request().url().startsWith(base) || !/^https?:/.test(r.request().url()) ? r.continue():r.abort());

// Localized labels are applied after insertion. Check the actual rendered toolbar, including history.
async function translatedToolbar(browser,lang) {
 const dict = require('../src/presentation/i18n/locales/'+lang+'.json');
 const page = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try {
  await offline(page);
  await page.goto(base+'/editor/?welcome=owned&lang='+lang);
  const title = page.locator('.xp-welcome .xp-title');
  await title.waitFor();
  assert.equal(await title.innerText(),dict['Space & size']);
  await page.locator('.xp-manual').tap();
  const toolbar = page.locator('[data-editor-id=toolbar]');
  await toolbar.locator('[data-action=resize]:visible').waitFor();
  await page.waitForTimeout(500);
  const clipped = await toolbar.locator('button:visible').evaluateAll(bs=>bs.filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.innerText));
  assert.deepEqual(clipped,[],lang+' has no clipped labels');
  for(const [key,label] of [['resize','Size'],['add-item','Fittings'],['handles','Fronts'],['fronts','Finish']]) {
   const button = toolbar.locator('[data-action="'+key+'"]');
   assert.ok(await button.isVisible(),lang+': '+label+' directly on the bar');
   assert.equal((await button.innerText()).trim(),dict[label]);
  }
  console.log(lang,'toolbar passed');
 } finally {await page.close()}
}
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
 try {
  for (const width of [375,1440]) {
   const touch = width < 900;
   const page = await browser.newPage({viewport:{width,height:touch?812:900},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
   page.setDefaultTimeout(60000);
   const errors=[];
   page.on('pageerror', e=>errors.push(e.message));
   page.on('console', e=>{if(e.type()==='error' && !e.text().includes('net::ERR_FAILED'))console.warn(e.text().slice(0,120))});
   await offline(page);
   const el = s=>page.locator(s).first();
   const tap = async s=>{if(touch)await el(s).tap();else await el(s).click()};
   const shot = async name=>{await page.waitForTimeout(600);await page.screenshot({path:shots+'/ux-'+name+'-'+width+'.png'})};
   await page.goto(base+'/editor/?welcome=owned');
   await el('.xp-next').waitFor();
   await page.waitForTimeout(1400);
   await el('.mobile-feedback:visible').waitFor({state:'hidden',timeout:16000});
   await shot('welcome');
   await tap('[data-space="alcove"]');
   await tap('.xp-manual');
   await page.waitForTimeout(800);
   const report=()=>page.evaluate(()=>window.furnidraw.describe());
   assert.equal((await report()).wardrobes.length,1,'Manual setup keeps the wardrobe');
   assert.equal(await el('[data-editor-id="toolbar"]').getAttribute('data-context'),'wardrobe');
   await shot('manual');
   for(const [key,label] of [['resize','Size'],['add-item','Fittings'],['handles','Fronts'],['fronts','Finish']]){
    const button=el('[data-action="'+key+'"]:visible');
    assert.equal((await button.textContent({timeout:3500})).trim(),label);
   }
   await tap('[data-view-mode="studio"]');
   await tap('[data-editor-id="menu-btn"]');
   await el('[data-editor-id="menu"]').waitFor();
   assert.ok(!await el('.studio-format-seg').isVisible());
   await tap('[data-editor-id="menu-btn"]');
   await page.goto(base+'/editor/?welcome=owned');
   await el('.xp-next').waitFor();
   await el('.xp-size input[data-axis=width]').fill('180');
   await tap('[data-space="alcove"]');
   await tap('[data-space="bedroom"]');
   assert.equal(await el('.xp-size input[data-axis=width]').inputValue(),'180');
   await tap('.xp-next');
   await el('.xp-thing input').waitFor();
   const colors = await el('.xp-next').evaluate(e=>[getComputedStyle(e).color,getComputedStyle(e).backgroundColor]);
   assert.notEqual(colors[1],'rgb(227, 221, 211)');
   await el('.mobile-feedback:visible').waitFor({state:'hidden',timeout:16000});
   await shot('counts');
   await el('.xp-thing input').fill('42');
   await tap('[data-persona=two]');
   await tap('[data-persona=custom]');
   assert.equal(await el('.xp-thing input').inputValue(),'42');
   await tap('[data-persona=everyday]');
   await tap('.xp-next');
   await el('.xp-reveal.show').waitFor();
   assert.equal((await report()).wardrobes[0].width,180);
   await shot('results');
   await tap('[data-go=edit]');
   await el('[data-action=resize]').waitFor();
   if(!await el('[data-action=auto]').isVisible()) await tap('[data-action=more]');
   await tap('[data-action=auto]:visible');
   await el('.layout-pick').waitFor();
   assert.equal(await page.locator('.idea:visible').count(),3);
   await page.locator('.layout-pick:visible').nth(0).click();
   await page.locator('.layout-pick:visible').nth(1).click();
   await tap('.layout-tools button');
   assert.equal(await page.locator('.idea:visible').count(),2);
   await el('.layout-tools').scrollIntoViewIfNeeded();
   await shot('compare');
   await tap('.layout-tools button');
   await page.locator('.layout-tools button').last().click();
   assert.ok(await page.locator('.idea:visible').count()>3);
   await tap('[data-editor-id=close-wizard]');
   await page.goto(base+'/editor/?welcome=owned');
   await el('.xp-next').waitFor();
   await tap('.xp-next');
   await tap('.xp-next');
   await el('.xp-reveal.show').waitFor();
   await tap('[data-go=size]');
   const field = el('[data-shape-field=width]');
   await field.fill('180');
   await field.press('Enter');
   await tap('.refit-action');
   await el('.refit-action:has-text("Apply new layout")').waitFor();
   assert.equal((await report()).wardrobes[0].width,240);
   await shot('refit');
   await tap('.refit-action');
   assert.equal((await report()).wardrobes[0].width,180);
   if(touch) await tap('[data-shape-act=undo]:visible');
   else await page.keyboard.press('ControlOrMeta+z');
   assert.equal((await report()).wardrobes[0].width,240);
   console.log(width,'passed');
   await page.close();
   assert.deepEqual(errors,[]);
  }
  for(const lang of ['es','de','fr','pl','pt','tr']) await translatedToolbar(browser,lang);
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
