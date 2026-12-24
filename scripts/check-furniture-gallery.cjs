const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
(async()=>{
  const browser = await chromium.launch({headless:true});
  try {
    for (const width of (process.env.GALLERY_WIDTH ? [Number(process.env.GALLERY_WIDTH)] : [390,1280])) {
      const touch=width<500;
      const page = await browser.newPage({viewport:{width,height:844},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(60000);
      await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      const spec={specVersion:1,room:{width:520,depth:360,height:270},wardrobes:[]};
      await page.goto(base+'/editor.html#spec='+encodeURIComponent(JSON.stringify(spec)));
      const add=page.locator('[data-editor-id="add-furniture-btn"]').first();
      const shot=async label=>{
        await page.waitForTimeout(500);
        if(process.env.GALLERY_OUTPUT)await page.screenshot({path:process.env.GALLERY_OUTPUT+width+label+'.jpg',quality:90,...(!touch?{clip:{x:0,y:0,width:380,height:844}}:{})});
      };
      await add.click();
      const tile=page.locator('[data-fc-category="wardrobe"]');
      await tile.waitFor();
      await shot('home');
      const sketch=page.locator('.fc-tiles > .fc-tile[data-sketch-new]:first-child');
      const checkFirst=async()=>{
        assert.equal(await page.locator('.furniture-catalog .card-rail').count(),1);
        assert.equal(await sketch.locator('svg.product-art').count(),1);
        const first=await sketch.boundingBox(),grid=await page.locator('.fc-tiles').boundingBox();
        if (touch) assert.equal(await sketch.evaluate(b=>getComputedStyle(b.parentElement).gridTemplateColumns.split(" ").length),3);
        assert.ok(first && grid && Math.abs(first.x-grid.x)<1 && Math.abs(first.y-grid.y)<1);
      };
      await checkFirst();
      assert.equal(await page.locator('[data-fc-room]').count(),7);
      assert.equal(await page.locator('.fc-tiles .fc-tile').count(),8);
      assert.ok(await page.locator('.furniture-catalog').evaluate(el=>{
        const row=el.querySelector('.rail-cards'), room=row.querySelector('.fc-tile'), category=el.querySelector('.fc-tiles [data-fc-category]');
        const size=b=>b.getBoundingClientRect().width;
        const columns=Math.round(size(row)/size(room));
        return Math.abs(size(room)-size(category))<1 && Math.abs(row.children[columns-1].getBoundingClientRect().right-row.getBoundingClientRect().right)<1;
      }));
      const expand=page.locator('[data-expand]');
      await expand.click();
      assert.equal(await page.locator('.rail-cards.expanded button').count(),12);
      assert.equal(await page.locator('.rail-paging:visible, .card-rail input, .fc-preview').count(),0);
      await shot('expanded');
      await page.locator('[data-more]').click();
      assert.ok(await page.locator('.rail-cards.expanded button').count()>12);
      while(await page.locator('[data-more]').isVisible()) await page.locator('[data-more]').click();
      assert.equal(await page.locator('[data-kind="room"]').count(),78);
      assert.equal(await page.locator('.rail-cards [data-shortcut]').count(),0);
      assert.equal(await page.locator('.rail-cards svg, .rail-cards [data-kind="set"]').count(),0);
      assert.equal(await page.locator('.rail-cards img[src^="/onboarding/"]').count(),78);
      await expand.click();
      assert.equal(await page.locator('.rail-cards button').count(),6);
      await expand.click();
      await page.locator('.fc-tiles .fc-tile img').first().evaluate(img=>img.decode());
      await page.locator('[data-fc-room="kitchen"]').click();
      assert.equal(await tile.count(),0);
      assert.equal(await page.locator('.rail-cards.expanded').count(),0);
      assert.ok(await page.locator('[data-design-card="kitchen-one-wall"]').count());
      await checkFirst();
      await page.locator('[data-fc-room="all"]').click();
      assert.ok(await page.locator('.fc-tiles .fc-tile img').count()>=7);
      await tile.click();
      await shot('wardrobe');
      const regular=page.locator('.fc-product[data-add-shape="regular"]');
      assert.equal(await regular.count(),1);
      assert.equal(await page.locator('[data-add-wardrobe]:visible').count(),0);
      assert.ok(await page.locator('.rail-cards [data-shortcut]').count()>=3);
      if(touch)assert.ok(await page.locator('.rail-cards').evaluate(el=>el.clientWidth<el.scrollWidth));
      const source=page.locator('[data-shortcut="piece-dressing-drawers"]');
      await source.scrollIntoViewIfNeeded();
      const rect=await source.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      const session=await page.context().newCDPSession(page);
      const send=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
      if(touch) await send('touchStart',x,y);
      else {await page.mouse.move(x,y);await page.mouse.down()}
      for(let n=1;n<=10;n++){
        const px=x+(width*.72-x)*n/10,py=y+(200-y)*n/10;
        if(touch)await send('touchMove',px,py);
        else await page.mouse.move(px,py);
      }
      await page.locator('.fc-ghost').waitFor();
      if(touch)await send('touchEnd');else await page.mouse.up();
      await page.waitForFunction(()=>window.furnidraw.describe().wardrobes.length>0);
      const pieces=await page.evaluate(()=>window.furnidraw.describe().wardrobes);
      assert.equal(pieces.length,1);
      assert.ok(pieces[0].from>260,'The piece follows the drop on the right half of the wall');
      assert.equal(await page.locator('.fc-ghost').count(),0);
      await page.locator('[data-editor-id="undo2"]').first().evaluate(b=>b.click());
      await page.waitForFunction(()=>!window.furnidraw.describe().wardrobes.length);
      await add.click();await tile.click();await regular.click();
      await page.waitForFunction(()=>window.furnidraw.describe().wardrobes.length===1);
      await page.locator('[data-editor-id="undo2"]').first().evaluate(b=>b.click());
      await page.waitForFunction(()=>!window.furnidraw.describe().wardrobes.length);
      await add.click();
      {
        const id='kitchen-one-wall';
        await page.locator('[data-fc-room="kitchen"]').click();
        await page.locator('[data-design-card="'+id+'"]').click();
        assert.equal(await page.locator('.fc-preview, [data-place]').count(),0);
        await page.waitForFunction(()=>window.furnidraw.describe().wardrobes.length>1);
        await page.locator('[data-editor-id="undo2"]').first().evaluate(b=>b.click());
        await page.waitForFunction(()=>!window.furnidraw.describe().wardrobes.length);
        await add.click();
      }
      await sketch.click();
      await page.locator('.sketch-sheet').waitFor({state:'visible'});
      assert.deepEqual(errors,[]);
      console.log('PASS',width);
      await page.close();
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
