// Shared mounted-sheet gesture checks. Run with Vite running.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const {selectFurniture}=require('./lib/select-furniture.cjs');
const base=process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
(async () => {
 const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try {
  for (const [width,height] of [[390,844],[844,390]].filter(([w])=>!process.env.SHEET_WIDTH||w===Number(process.env.SHEET_WIDTH))) for (const [name,id] of [['Settings','left'],['Add item','pop2'],['Item settings','pop3'],['Divider settings','pop4'],['Auto design','wizard']].filter(([,id])=>!process.env.SHEET_ID||id===process.env.SHEET_ID)) {
   const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   // Mount a known editor independently of the design library and saved sessions. The page carries the studio entry every
   // page Vite serves has (B86), taken from the editor page, as the editor installs its catalog from it.
   const entry=(await (await page.request.get(base+'/editor.html')).text()).match(/<script[^>]*id="fd-business"[^>]*>[\s\S]*?<\/script>/)?.[0];
   assert.ok(entry,'the editor page carries its studio entry');
   await page.route(base+'/mobile-sheet-fixture',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor-root{margin:0;width:100%;height:100%;overflow:hidden}</style>'+entry+'</head><body><div id="editor-root"></div></body></html>'}));
   await page.goto(base+'/mobile-sheet-fixture');
   await page.evaluate(async id=>{
    const {mountEditor}=await import('/src/presentation/editor/mount-editor.ts');const {platformMount}=await import('/scripts/lib/platform-mount.mjs');
    const {createEditorState}=await import('/src/application/projects/editor-state.ts'); const { catalogPort } = await import('/src/domain/catalog/catalog-port.ts'); const { platformCatalog } = await import('/src/domain/catalog/platform-catalog.ts'); const platform = catalogPort(platformCatalog());
    const state=createEditorState(platform);state.doors='none';state.open=true;
    state.secs[0]=[{k:'shelf',h:30}];state.item=id==='pop3'?0:-1;
    state.dividers=[{i:0,orientation:'horizontal',x0:0,x1:64.3,y:100,area:{x0:0,x1:64.3,y0:0,y1:218.4}}];
    state.divider=id==='pop4'?0:-1;
    window.sheetEditor=mountEditor({...platformMount(),root:document.querySelector('#editor-root'),initialScene:{
     wardrobes:[{id:1,name:'Furniture',x:0,y:0,z:0,angle:0,state}],activeWardrobe:1,nextWardrobeId:2}});
    document.querySelector('#editor-root').style.setProperty('--safe-bottom','34px');
   },id);
   const control=id=>page.locator(`[data-editor-id="${id}"]`);
   await control('add-furniture-btn').waitFor();
   if(id==='left') {
    await page.evaluate(()=>{
     const root=document.querySelector('#editor-root').shadowRoot;
     root.querySelector('[data-editor-id="left"]').dataset.contextSection='resize';
     root.querySelector('[data-editor-id="app"]').classList.add('props-open');
    });
   }
   else if(id==='pop2') {
    await control('add-furniture-btn').tap();
   }
   else if(id==='wizard') await control('launch-wizard').evaluate(b=>b.click());
   else {
    // Mount the item/divider sheet independently of scene selection. Their
    // actual selection and form workflows are covered by check-mobile.cjs.
    await page.evaluate(id=>{
     const root=document.querySelector('#editor-root').shadowRoot;
     const panel=root.querySelector(`[data-editor-id="${id}"]`);
     panel.classList.add('show');panel.dataset.contextSection='resize';
     root.querySelector('[data-editor-id="app"]').classList.add('inspecting');
    },id);
   }
   const panel=id==='wizard'?control(id).locator('.wizard-shell'):control(id);
   await panel.waitFor();
   assert.equal(await control('toolbar').isVisible(),false,`${name}: panel takes over toolbar`);
   // Add is a catalogue, as Finish is: it rises to the editor's full height. The other drawers stay within half.
   const catalogue=id==='pop2';
   const bounded=async()=>{
    if(id==='wizard')return;
    const sheet=await panel.boundingBox(),editor=await control('app').boundingBox();
    const rising=catalogue&&await panel.evaluate(e=>e.dataset.sheetPosition==='expanded'||e.hasAttribute('data-sheet-dragging'));
    if(rising)assert.ok(sheet.y>=editor.y-1&&sheet.height<=editor.height+1,`${name}: catalogue stays within the editor (${sheet.y}+${sheet.height}/${editor.height})`);
    else assert.ok(sheet.height<=editor.height/2+1,`${name}: drawer must stay within half the visible editor (${sheet.height}/${editor.height})`);
   };
   await bounded();
   const drag=async distance=>{
    await panel.evaluate((e,distance)=>{
     e.scrollTop=0;
     const target=e.querySelector('.mobile-sheet-handle'),b=target.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
     const send=(type,dy)=>{
      const touch=new Touch({identifier:1,target,clientX:x,clientY:y+dy});
      target.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[touch],changedTouches:[touch]}));
     };
     send('touchstart',0);send('touchmove',distance);
    },distance);
    assert.ok(await panel.evaluate(e=>e.hasAttribute('data-sheet-dragging')||parseFloat(e.style.translate.split(' ')[1])>0),`${name}: drag from the handle`);
    await bounded();
    const scene=await control('view').boundingBox(),sheet=await panel.boundingBox();
    if(id!=='wizard')assert.ok(scene.y+scene.height>=sheet.y-1,`${name}: no canvas gap during handle dragging`);
    await panel.evaluate(e=>e.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[]})));
   };
   if(id==='wizard') await drag(100);
   await drag(-100);
   assert.equal(await panel.getAttribute('data-sheet-position'),id==='wizard'?'full':'expanded',`${name}: expand from the handle`);
   await bounded();
   if(catalogue){
    await page.waitForTimeout(400);
    const sheet=await panel.boundingBox(),editor=await control('app').boundingBox();
    assert.ok(sheet.y<=editor.y+8+1&&sheet.y+sheet.height>=editor.y+editor.height-1,`${name}: expanded, the catalogue fills the editor (${sheet.y}+${sheet.height}/${editor.height})`);
   }
   await drag(100);
   assert.equal(await panel.getAttribute('data-sheet-position'),'compact',`${name}: lower from the body`);
   if(id!=='wizard') {
    const scrollHandle=await panel.evaluateHandle(e=>[e,...e.querySelectorAll('*')].find(node=>
     node.scrollHeight>node.clientHeight+1&&/auto|scroll/.test(getComputedStyle(node).overflowY))??null);
    const scroller=scrollHandle.asElement();
    if(scroller) {
     await scroller.evaluate(e=>e.scrollTop=0);
     const b=await scroller.boundingBox(),x=b.x+8,y=b.y+b.height*.78,cdp=await page.context().newCDPSession(page);
     const startTarget=await page.evaluate(({x,y})=>{
      const e=document.querySelector('#editor-root').shadowRoot.elementFromPoint(x,y);
      return {tag:e.tagName,cls:e.className,action:getComputedStyle(e).touchAction};
     },{x,y});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
     for(let n=1;n<=10;n++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-65*n/10,id:1}]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     await page.waitForTimeout(200);
     const scrollState=await scroller.evaluate(e=>({top:e.scrollTop,height:e.scrollHeight,client:e.clientHeight,overflow:getComputedStyle(e).overflowY,position:e.dataset.sheetPosition}));
     if(scrollState.top===0)await page.screenshot({path:'/tmp/wardrobe-sheet-scroll-failure.png'});
     assert.ok(scrollState.top>0,`${name}: first upward swipe scrolls overflowing content (${JSON.stringify({startTarget,scrollState})})`);
     assert.equal(await panel.getAttribute('data-sheet-position'),'compact',`${name}: scrolling does not expand the drawer`);
     await bounded();
     console.log(`PASS ${width}×${height} ${name}: native touch scroll on first swipe`);
    }
    await scrollHandle.dispose();
    await page.evaluate(height=>{
     const root=document.querySelector('#editor-root');
     root.style.height=`${Math.round(height*.6)}px`;root.setAttribute('data-keyboard-open','');
    },height);
    await bounded();
    if(id==='pop4')await page.screenshot({path:`/tmp/wardrobe-sheet-keyboard-${width}.png`});
    await page.evaluate(()=>{
     const root=document.querySelector('#editor-root');root.style.height='100%';root.removeAttribute('data-keyboard-open');
    });
    await bounded();
   }
   await drag(90);
   assert.equal(await panel.isVisible(),false,`${name}: close from the body`);
   assert.equal(await control('toolbar').isVisible(),true,`${name}: closing restores toolbar`);
   console.log(`PASS ${width}×${height} ${name}: handle drag, expand/lower/close${id==='wizard'?', full-screen overlay':', height limit, no gap'}`);
   await page.close();
  }
  // Finish is a catalogue to browse: unlike the drawers above it opens to the editor's full height, over the top pills.
  for (const [width,height] of [[390,844],[844,390]].filter(([w])=>!process.env.SHEET_WIDTH||w===Number(process.env.SHEET_WIDTH))) {
   if(process.env.SHEET_ID&&process.env.SHEET_ID!=='finish')continue;
   const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   await page.route('https://*.supabase.co/**',r=>r.fulfill({status:400,contentType:'application/json',body:'{}'}));
   await page.goto(base+'/#spec='+encodeURIComponent(JSON.stringify({specVersion:1,wardrobes:[{width:200,height:230,depth:60}]})));
   const control=id=>page.locator(`[data-editor-id="${id}"]`),panel=control('left'),cdp=await page.context().newCDPSession(page);
   await page.waitForTimeout(500);await selectFurniture(page,{touch:true});
   // Finish is on the bar when there is room, otherwise under More.
   const finish=control('toolbar').locator('[data-action="fronts"]:visible');
   if(await finish.count())await finish.tap();
   else{await control('toolbar').locator('[data-action="more"]:visible').tap();await page.waitForTimeout(200);await page.locator('[data-action="fronts"]:visible').first().tap();}
   await page.waitForTimeout(400);
   assert.equal(await panel.getAttribute('data-context-section'),'fronts','Finish opens in the settings drawer');
   const editor=await control('app').boundingBox(),sheet=()=>panel.boundingBox();
   const swipe=async(x,y,dy)=>{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    for(let n=1;n<=10;n++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.max(1,y+dy*n/10),id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(350);
   };
   const handle=async()=>{const b=await panel.locator('.mobile-sheet-handle').boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2};};
   const full=async(why)=>{
    const s=await sheet();
    assert.equal(await panel.getAttribute('data-sheet-position'),'expanded',why);
    assert.ok(s.y<=editor.y+8+1&&s.y+s.height>=editor.y+editor.height-1,`${why}: fills the editor (${s.y}+${s.height}/${editor.height})`);
    const top=await control('app').evaluate((app,[x,y])=>app.getRootNode().elementFromPoint(x,y)?.closest('[data-editor-id="left"]')!==null,[editor.x+editor.width*.15,s.y+24]);
    assert.ok(top,`${why}: drawer covers the top pills`);
   };
   const half=async(why)=>{
    const s=await sheet();
    assert.equal(await panel.getAttribute('data-sheet-position'),'compact',why);
    assert.ok(s.height<=editor.height/2+1,`${why}: back within half (${s.height}/${editor.height})`);
   };
   await half('Finish opens compact');
   {const h=await handle();await swipe(h.x,h.y,-editor.height);}
   await full('Dragging the handle up opens Finish fully');
   // Fully open, an upward swipe over the catalogue scrolls it.
   await swipe(editor.x+editor.width/2,editor.y+editor.height*.7,-160);
   assert.ok(await panel.evaluate(e=>e.scrollTop)>0,'Fully open, the catalogue scrolls');
   await full('Scrolling keeps Finish fully open');
   await panel.evaluate(e=>{e.scrollTop=0;});
   {const h=await handle();await swipe(h.x,h.y,editor.height*.4);}
   await half('Dragging the handle down lowers Finish');
   await panel.locator('.mobile-sheet-handle').tap();await page.waitForTimeout(350);
   await full('A tap on the handle opens Finish fully');
   await panel.locator('.mobile-sheet-handle').tap();await page.waitForTimeout(350);
   await half('A second tap lowers Finish');
   // Opening a row lower down keeps it where it was. As on an iPhone: no scroll anchoring (Safari has none), and cards off
   // screen held at a placeholder height unlike their real one (system fonts differ). What stays put must then be the
   // panel's own doing: the rows above keep their cards and the sizes remembered for them (material-panel.ts).
   {
    await panel.locator('.mobile-sheet-handle').tap();await page.waitForTimeout(350);
    await panel.evaluate(e=>{e.style.overflowAnchor='none';const s=e.ownerDocument.createElement('style');s.id='iphone-like';
     s.textContent='.mp-card{contain-intrinsic-size:auto 60px!important}';e.getRootNode().append(s);});
    await panel.evaluate(e=>e.scrollTop=e.scrollHeight);await page.waitForTimeout(300);await panel.evaluate(e=>e.scrollTop=0);await page.waitForTimeout(300);
    // The last row that opens: the most rows above it, most of them far off screen.
    const key=await panel.locator('.mp-body > .mp-row:has(.mp-more)').last().getAttribute('data-row');
    const more=panel.locator(`.mp-body > .mp-row[data-row="${key}"] .mp-more`);
    await more.scrollIntoViewIfNeeded();await page.waitForTimeout(300);
    const top=()=>panel.locator(`.mp-body > .mp-row[data-row="${key}"]`).evaluate(r=>r.getBoundingClientRect().top);
    const before=await top();
    await more.tap();await page.waitForTimeout(600);
    assert.ok(Math.abs(await top()-before)<2,`Opening a row keeps it in place (${before} → ${await top()})`);
    assert.equal(await more.textContent(),'Less');
    await more.tap();await page.waitForTimeout(600);
    assert.ok(Math.abs(await top()-before)<2,'Closing it keeps it in place too');
    await panel.evaluate(e=>{e.style.overflowAnchor='';e.getRootNode().getElementById('iphone-like')?.remove();e.scrollTop=0;});
   }
   console.log(`PASS ${width}×${height} Finish: opens fully from the handle (drag or tap), over the top pills, scrolls, lowers to compact, rows open in place`);
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exit(1);});
