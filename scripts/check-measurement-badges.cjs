const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {openSize,setSize}=require('./lib/size-field.cjs');
const {selectFurniture}=require('./lib/select-furniture.cjs');
const base=process.env.MOBILE_TEST_URL||'http://127.0.0.1:4173';
// One measurement component on the model for a wardrobe, a fitting, a fitting's gap and a Studio wall: each is a
// control showing its value, an arrow key on it changes that by a millimetre as one undo step, and it follows edits made in Size.
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{for(const width of [375,1440]){
  const touch=width===375,page=await browser.newPage({viewport:{width,height:812},hasTouch:true,isMobile:touch,reducedMotion:'reduce'}),errors=[];
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://*.supabase.co/**',r=>r.fulfill({status:400,contentType:'application/json',body:'{}'}));
  const el=id=>page.locator(`[data-editor-id="${id}"]`),report=()=>page.evaluate(()=>window.furnidraw.describe());
  const load=async spec=>{await page.goto('about:blank');await page.goto(base+'/#spec='+encodeURIComponent(JSON.stringify(spec)));await el('view').waitFor();await page.waitForTimeout(700);};
  /** A measurement shows its value; an arrow key on it changes it a millimetre (Up adds, Down takes away; `step` is the
   * one to try), and one undo takes it back. */
  const edits=async(badge,value,what,step=.1)=>{
   await badge.waitFor();
   assert.equal(await badge.getAttribute('role'),'slider',what+' is a control');
   assert.equal(await badge.getAttribute('data-measurement-readonly'),'false');
   assert.match(await badge.getAttribute('title')||'',/tap to type/i,what+' says how to change it');
   assert.ok(Math.abs(Number(await badge.getAttribute('aria-valuenow'))-value)<.051,what+' reads '+value+': '+await badge.getAttribute('aria-valuenow'));
   const before=JSON.stringify(await report());
   await badge.focus();await page.keyboard.press(step>0?'ArrowUp':'ArrowDown');await page.waitForTimeout(250);
   const after=page.locator('[data-measurement-badge="'+await badge.getAttribute('data-measurement-badge')+'"]');
   assert.ok(Math.abs(Number(await after.getAttribute('aria-valuenow'))-(value+step))<.051,what+' changes a millimetre from '+value+': '+await after.getAttribute('aria-valuenow')+' '+await after.getAttribute('aria-label'));
   assert.notEqual(JSON.stringify(await report()),before,'An arrow key on '+what+' changes the design');
   await el('c').focus();await page.keyboard.press('ControlOrMeta+z');await page.waitForTimeout(250);
   assert.equal(JSON.stringify(await report()),before,'One undo restores '+what);
  };
  await load({specVersion:1,wardrobes:[{width:200,height:230,depth:60}]});
  await selectFurniture(page,{touch});
  await edits(page.locator('.scrub-w:visible'),200,'Wardrobe width');
  await openSize(page);await setSize(page,'w',211.5);await page.waitForTimeout(250);
  assert.equal((await report()).wardrobes[0].width,211.5);await edits(page.locator('.scrub-w:visible'),211.5,'Wardrobe width after Size');
  await el('c').focus();await page.keyboard.press('ControlOrMeta+z');await page.waitForTimeout(250);assert.equal((await report()).wardrobes[0].width,200);
  // Add and select a real fitting through the existing UI and scene hit testing.
  await el('left-close').dispatchEvent('click');await page.waitForTimeout(400);
  if(!await page.locator('.lbl.add:visible').count()){await selectFurniture(page,{touch});await page.waitForTimeout(300);}
  await page.locator('.lbl.add:visible').first().click();await page.waitForTimeout(300);
  await el('pop2').locator('[data-m="short"]').first().click();await page.waitForTimeout(350);
  select:for(const y of [.6,.55,.65,.5,.75,.8,.4,.3])for(const x of [.5,.35,.45,.6,.65]){
   const b=await el('view').boundingBox();await page.mouse.click(b.x+b.width*x,b.y+b.height*y);
   if(await el('toolbar').getAttribute('data-context')==='item')break select;
  }
  assert.equal(await el('toolbar').getAttribute('data-context'),'item','A fitting is chosen');
  await el('toolbar').locator('[data-action="resize"]:visible').click();await page.waitForTimeout(400);
  const item=page.getByRole('slider',{name:'Item height',exact:true});await item.waitFor();
  const old=Number(await item.getAttribute('aria-valuenow'));await edits(item,old,'Item height');
  await el('ih').fill(String(old-5));await el('ih').press('Tab');await page.waitForTimeout(300);
  await edits(page.getByRole('slider',{name:'Item height',exact:true}),old-5,'Item height after Size');
  // The gap it has (a fitting on the base board has none below it, only above).
  const gap=page.locator('[role="slider"][aria-label="Distance above item"]:visible, [role="slider"][aria-label="Distance below item"]:visible').first();await gap.waitFor();
  // It stands on the base board, so its gap above can only shrink (it rises a millimetre).
  await edits(gap,Number(await gap.getAttribute('aria-valuenow')),'The gap beside the item',-.1);
  await page.screenshot({path:'/tmp/wardrobe-shared-badges-'+width+'.png'});console.log(`PASS ${width}px: wardrobe, item and gap measurements change by key, undo in one step and follow Size`);
  // A Studio wall's length, chosen by real hit testing.
  await load({specVersion:1,room:{width:300,depth:250,height:270},wardrobes:[]});
  await page.locator('[data-view-mode="studio"]').click();await page.waitForTimeout(350);
  const wall=page.getByRole('slider',{name:'Wall length',exact:true});
  selectWall:for(const y of [.4,.3,.5,.6,.25])for(const x of [.5,.35,.65,.25,.75]){
   const b=await el('view').boundingBox();await page.mouse.click(b.x+b.width*x,b.y+b.height*y);
   if(await wall.count())break selectWall;
  }
  await wall.waitFor();await page.waitForTimeout(300);
  const lengths=(await report()).room.walls.map(w=>w.length),length=Number(await wall.getAttribute('aria-valuenow'));
  assert.ok(lengths.some(l=>Math.abs(l-length)<.051),'The wall measurement reads a real wall length: '+length+' of '+lengths);
  await edits(wall,length,'Wall length');
  await page.screenshot({path:'/tmp/wardrobe-shared-studio-'+width+'.png'});
  assert.deepEqual(errors,[]);console.log(`PASS ${width}px: shared editable measurements for cabinet, item, clearance and Studio wall`);
  await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
