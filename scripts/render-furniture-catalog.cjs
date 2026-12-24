// Run beside Vite. Capture the pieces of Add furniture with our product studio, on a plain light ground, once per design.
// Names on the command line render those alone; REPLACE=1 renders the ones that have a picture too.
// The reduced buffer, light sample count and plain ground only affect this isolated browser.
const {chromium}=require('playwright');
const fs=require('node:fs');
const {isStudio,onLightGround}=require('./lib/light-ground.cjs');
const base=process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const out='public/assets/furniture';
// Shut, its one front says nothing of what is behind it: shown open.
const shownOpen=new Set(['kitchen-bins']);
// What lies in the worktop is seen from above.
const fromAbove=new Set(['kitchen-sink-top','kitchen-hob-top','kitchen-laundry-sink']);
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1200,height:820},reducedMotion:'reduce'});
    await page.routeWebSocket('**/*',ws=>ws.close());
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if(url.origin!==base) return r.abort();
      if(!isStudio(url)&&!/product-preview\.ts$/.test(url.pathname)) return r.continue();
      const response=await r.fetch(), served=await response.text();
      const body=(isStudio(url)?onLightGround(served):served).replace(/canvas.width = 960/,'canvas.width = 640')
        .replace(/canvas.height = 1200/,'canvas.height = 480').replace(/SAMPLES = 40/,'SAMPLES = 24')
        .replace(/1536, 1536/,'1024, 1024').replace(/shot\(["']front["']\)/,'shot("angle")');
      await r.fulfill({response,body});
    });
    const editor=selector=>page.locator(selector).first(), press=selector=>editor(selector).evaluate(b=>b.click());
    const pieces=async()=>page.evaluate(()=>window.furnidraw.describe().wardrobes.length);
    const spec={specVersion:1,room:{width:420,depth:360,height:280},wardrobes:[]};
    const start=async()=>{
      await page.goto('about:blank');
      await page.goto(base+'/editor.html#spec='+encodeURIComponent(JSON.stringify(spec)));
      await editor('.fc-tile[data-fc-category]').waitFor();
    };
    await start();
    const found=[];
    for(const category of await page.locator('.fc-tile[data-fc-category]').evaluateAll(tiles=>tiles.map(t=>t.dataset.fcCategory))){
      await press(`.fc-tile[data-fc-category="${category}"]`);
      for(const key of await page.locator('.fc-pieces [data-fc-add]').evaluateAll(cards=>cards.filter(c=>c.querySelector('img')).map(c=>c.dataset.fcAdd))) found.push([category,key]);
      await press('.fc-way [data-fc-category=""]');
    }
    const asked=process.argv.slice(2), made=new Set();
    for(const [category,key] of found){
      const file=`${out}/${key.replace(/^(kitchen-.*-empty)-.*/,'$1')}.webp`;
      if(made.has(file)||(asked.length?!asked.includes(key):fs.existsSync(file)&&!process.env.REPLACE)) continue;
      made.add(file);
      await start();
      await page.evaluate(from=>{window.shownFrom=from},fromAbove.has(key)?.62:.19);
      await press(`.fc-tile[data-fc-category="${category}"]`);
      await press(`.fc-pieces [data-fc-add="${key}"]`);
      for(let i=0;i<40&&!await pieces();i++) await page.waitForTimeout(250);
      await page.waitForTimeout(400);
      if(shownOpen.has(key)){
        await press('[data-editor-id="toolbar"] [data-action="open-fronts"]');
        await page.waitForTimeout(2500);
      }
      await press('.product-open');
      const modal=page.locator('.product-preview');
      await modal.locator('.product-save:enabled').waitFor({state:'attached',timeout:60000});
      const data=await modal.locator('canvas').evaluate(c=>c.toDataURL('image/webp',.94).split(',')[1]);
      fs.writeFileSync(file,Buffer.from(data,'base64'));
      console.log(key,data.length);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
