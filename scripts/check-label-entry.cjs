const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {selectFurniture}=require('./lib/select-furniture.cjs');
const {openSize,sizeField}=require('./lib/size-field.cjs');
const engine=process.env.LABEL_BROWSER==='webkit'?webkit:chromium;
// Measurements on the model are controls: a tap on one opens a field in place (large enough that a phone does not
// zoom), Enter keeps the typed value, Escape keeps the old one, and one undo restores it. The same values typed in
// Size behave the same way.
(async()=>{const browser=await engine.launch({headless:true,...(engine===chromium?{executablePath:process.env.CHROME_PATH}:{})});try{
 for(const width of [375,1440]){
  const touch=width===375,page=await browser.newPage({viewport:{width,height:812},hasTouch:true,isMobile:touch,reducedMotion:'reduce'}),errors=[];
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://*.supabase.co/**',r=>r.fulfill({status:400,body:'{}'}));
  await page.goto((process.env.MOBILE_TEST_URL||'http://127.0.0.1:4173')+'/#spec='+encodeURIComponent(JSON.stringify({specVersion:1,wardrobes:[{width:200,height:230,depth:60}]})));
  const el=id=>page.locator(`[data-editor-id="${id}"]`),size=()=>page.evaluate(()=>{const w=window.furnidraw.describe().wardrobes[0];return {w:w.width,h:w.height,d:w.depth};});
  await page.waitForTimeout(500);await selectFurniture(page,{touch});
  const before=await size();
  // Depth only reads on the model (its label lies across the fittings); it is typed in Size below.
  assert.equal(await page.locator('.scrub-d:visible').getAttribute('role'),'meter','The depth measurement lets taps through to the model');
  for(const key of ['w','h']){
   const badge=page.locator(`.scrub-${key}:visible`);await badge.waitFor();
   assert.equal(await badge.getAttribute('role'),'slider','The '+key+' measurement is a control');
   assert.equal(Number(await badge.getAttribute('aria-valuenow')),before[key]);
   const b=await badge.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
   if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);await page.waitForTimeout(300);
   const input=page.locator('.measurement-badge input');
   assert.equal(await input.count(),1,'A tap opens a field on the '+key+' measurement');
   assert.ok(await input.evaluate(e=>e===e.getRootNode().activeElement),'The field has the focus, so a phone shows its keyboard');
   assert.ok(Number(await input.evaluate(e=>getComputedStyle(e).fontSize.replace('px','')))>=16,'No small-input Safari auto zoom on the '+key+' label');
   // Escape keeps the old value.
   await input.fill(String(before[key]-3));await input.press('Escape');await page.waitForTimeout(250);
   assert.deepEqual(await size(),before,'Escape changes nothing');
   if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);await page.waitForTimeout(300);
   await input.fill(String(before[key]-3.4));await input.press('Enter');await page.waitForTimeout(300);
   assert.equal((await size())[key],before[key]-3.4,'The typed '+key+' is kept to the millimetre');
   assert.equal(await page.locator('.measurement-badge input').count(),0,'Enter closes the field');
   await el('c').focus();await page.keyboard.press('ControlOrMeta+z');await page.waitForTimeout(250);
   assert.deepEqual(await size(),before,'One undo restores the '+key);
   if(!/wardrobe/.test(await el('toolbar').getAttribute('data-context')||''))await selectFurniture(page,{touch});
  }
  await openSize(page);
  for(const key of ['w','d','h']){
   const field=sizeField(page,key);await field.waitFor({state:'visible'});
   assert.ok(Number(await field.evaluate(e=>getComputedStyle(e).fontSize.replace('px','')))>=16,'No small-input Safari auto zoom on the '+key+' field');
   await field.fill(String(before[key]+2));await field.press('Tab');await page.waitForTimeout(250);
   assert.equal((await size())[key],before[key]+2);
   assert.equal(Number(await page.locator(`.scrub-${key}`).first().getAttribute('aria-valuenow')),before[key]+2,'The measurement follows the typed value');
   await el('c').focus();await page.keyboard.press('ControlOrMeta+z');await page.waitForTimeout(250);
   assert.equal((await size())[key],before[key],'One undo restores the value');
  }
  await page.screenshot({path:`/tmp/wardrobe-label-entry-${width}.png`});assert.deepEqual(errors,[]);
  console.log(`PASS ${width}px: measurements on the model and Size fields take typed values without phone zoom, one-step undo`);await page.close();
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
