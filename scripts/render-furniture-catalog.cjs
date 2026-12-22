// Run beside Vite. Capture the actual offered pieces with our product studio, once per design.
// The reduced buffer and light sample count only affect this isolated browser.
const {chromium}=require('playwright');
const fs=require('node:fs');
const base=process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const out='public/assets/furniture';
// Shut, its one front says nothing of what is behind it: shown open, from its side and above.
const shownOpen=new Set(['kitchen-bins']);
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:1200,height:820},reducedMotion:'reduce'});
    await page.routeWebSocket('**/*',ws=>ws.close());
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if(url.origin!==base) return r.abort();
      if(!/product-(preview|studio)\.ts$/.test(url.pathname)) return r.continue();
      const response=await r.fetch();
      const body=(await response.text()).replace(/canvas.width = 960/,'canvas.width = 480')
        .replace(/canvas.height = 1200/,'canvas.height = 360').replace(/SAMPLES = 40/,'SAMPLES = 10')
        .replace(/(["']angle["'] \? )(\.43)/,'$1window.shownOpen ? .85 : $2')
        .replace('camera.lookAt(target);', 'if(window.shownOpen) camera.position.y += distance * .42; else if(size.y < size.x * .48) camera.position.y += distance * .69; camera.lookAt(target);')
        .replace(/1536, 1536/,'1024, 1024').replace(/shot\(["']front["']\)/,'shot("angle")');
      await r.fulfill({response,body});
    });
    const spec={specVersion:1,room:{width:420,depth:360,height:280},wardrobes:[]};
    await page.goto(base+'/editor.html#spec='+encodeURIComponent(JSON.stringify(spec)));
    const add=page.locator('[data-editor-id="add-furniture-btn"]').first();
    const open=async()=>{await add.click();await page.locator('.fc-tile').first().waitFor()};
    await open();
    const cards=await page.locator('.mobile-add-products [data-product-category]').evaluateAll(ls=>ls.flatMap(b=>{
      const d=b.dataset, kind=['shape','piece','kitchen'].find(k=>b.hasAttribute('data-add-'+k));
      if(!kind)return [];
      const id=b.getAttribute('data-add-'+kind);
      return [{id,kind,category:d.productCategory,empty:d.addEmpty!==undefined}];
    }));
    const done=new Set();
    for(const {id,kind,category,empty} of cards){
      const key=kind+'-'+id+(empty?'-empty':'');
      if(done.has(key)||process.argv.length>2&&!process.argv.slice(2).includes(key)) continue;
      done.add(key);
      const file=out+'/'+key+'.webp';
      if(fs.existsSync(file)&&!process.env.REPLACE)continue;
      await page.locator('[data-fc-category="'+category+'"]').click();
      const card=page.locator('.mobile-add-products [data-add-'+kind+'="'+id+'"]'+(empty?'[data-add-empty]':':not([data-add-empty])')+':visible').first();
      await card.evaluate(b=>b.click());
      try{
        await page.waitForFunction(()=>window.furnidraw.describe().wardrobes.length===1,null,{timeout:4000});
      }catch{ console.warn('Skipped',key);await page.locator('[data-fc-back]').click();continue; }
      await page.waitForTimeout(380);
      await page.evaluate(open=>{window.shownOpen=open},shownOpen.has(key));
      if(shownOpen.has(key)){
        await page.locator('[data-editor-id="toolbar"] [data-action="open-fronts"]').first().evaluate(b=>b.click());
        await page.waitForTimeout(2500);
      }
      await page.locator('.product-open').evaluate(b=>b.click());
      const modal=page.locator('.product-preview');
      await modal.locator('.product-save:enabled').waitFor({state:'attached',timeout:45000});
      const data=await modal.locator('canvas').evaluate(c=>c.toDataURL('image/webp',.94).split(',')[1]);
      fs.writeFileSync(file,Buffer.from(data,'base64'));
      console.log(key,data.length);
      await modal.locator('.product-close').click();
      await page.locator('[data-editor-id="undo2"]').first().evaluate(b=>b.click());
      try {await page.waitForFunction(()=>!window.furnidraw.describe().wardrobes.length,null,{timeout:1500})} catch { await page.reload() }
      await open();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
