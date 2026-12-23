// The room (Studio) in the real editor: open a room, select a wall on the model, drag it,
// undo, add a door, type a size, deselect. Desktop with a mouse and a phone with touch. Then two wardrobes
// facing each other: the one in front steps aside when you add to the other. Needs the dev
// server at 127.0.0.1:5173 (or MOBILE_TEST_URL). Screenshots go to docs/verification/ (or STUDIO_SHOTS).
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const shots=process.env.STUDIO_SHOTS||path.join(__dirname,'..','docs','verification');
require('node:fs').mkdirSync(shots,{recursive:true});
const base=process.env.MOBILE_TEST_URL||'http://127.0.0.1:5173';
// Where the back wall is once the Bedroom is framed in Studio (fraction of the view); `stairs` is the back wall of the
// Under stairs room, below the stairs.
const VIEWS=[{name:'desktop',width:1440,height:900,wall:[.5,.49],stairs:[.39,.67]},{name:'phone',width:375,height:812,wall:[.5,.49],stairs:[.39,.55]}];
// Every design opens with a room: a design link sets which one, so the view is the same each run.
const roomLink=template=>'/editor.html#spec='+encodeURIComponent(JSON.stringify({specVersion:1,room:{template},wardrobes:[]}));
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try { for(const view of VIEWS) {
  const phone=view.width<=900;
  const page=await browser.newPage({viewport:{width:view.width,height:view.height},isMobile:phone,hasTouch:phone,deviceScaleFactor:2});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+roomLink('bedroom'));
  const el=id=>page.locator(`[data-editor-id="${id}"]`), toolbar=el('toolbar');
  const tap=async locator=>{ if(phone) await locator.tap(); else await locator.click(); await page.waitForTimeout(250); };
  const shot=name=>page.screenshot({path:path.join(shots,`studio-${name}-${view.name}.jpg`)});
  const context=()=>toolbar.getAttribute('data-context');
  // The room is edited in the Studio view; with nothing selected there, Add opens the room's parts (walls and rooms first).
  const studioView=async()=>{ await tap(page.locator('button[data-view-mode="studio"]:visible')); await page.waitForTimeout(1200); };
  const openRoom=async template=>{ await page.goto(base+roomLink(template)); await el('add-furniture-btn').waitFor(); await studioView(); };
  // With a wall selected, Add opens what goes on it, a tab each (utilities, openings, ceiling, fixtures).
  const addToWall=async(tab,item)=>{ await tap(toolbar.locator('[data-action="new"]'));
    await tap(el('pop2').locator('[data-wall-tab][data-category="'+tab+'"]')); await tap(el('pop2').locator(item)); };
  await el('add-furniture-btn').waitFor();

  // In Studio, Add holds the room's parts, never wardrobe fittings, and adds to the scene: nothing gets selected.
  await studioView();
  assert.equal(await context(),'studio','Studio opens with nothing selected');
  await tap(toolbar.locator('[data-action="new"]'));
  assert.equal(await context(),'studio','Add in Studio leaves no wardrobe selected');
  assert.ok(await page.locator('.mobile-add-products [data-studio="bedroom"]:visible').count()>0,'rooms to choose from');
  assert.deepEqual(await page.locator('.mobile-add-categories > button:visible').evaluateAll(es=>es.filter(e=>!('studioTab' in e.dataset)).map(e=>e.textContent)),[],'only the room\'s own tabs under Add');
  assert.equal(await page.locator('.mobile-add-products [data-m]:visible').count(),0,'no fittings under Add');
  await tap(el('px'));
  assert.equal(await page.locator('[data-editor-id="pop2"].show').count(),0,'× closes the panel');
  await shot('room');

  // Tapping a wall selects it: handles, its inside length, and its actions in the toolbar.
  const box=await el('view').boundingBox(), at={x:box.x+box.width*view.wall[0],y:box.y+box.height*view.wall[1]};
  if(phone) await page.touchscreen.tap(at.x,at.y); else await page.mouse.click(at.x,at.y);
  await page.waitForTimeout(500);
  assert.equal(await context(),'wall','the back wall is selected');
  assert.deepEqual(await toolbar.locator('.contextual-actions [data-action]').evaluateAll(es=>es.map(e=>e.dataset.action)),['new','wall-size','wall-paint','more']);
  assert.ok(await page.locator('.room-handle.point').count()>=2,'its corners have handles');
  assert.equal(await page.locator('.room-label',{hasText:'400 cm'}).count(),1,'its inside length shows');
  await shot('wall-selected');

  // No grip: the selected wall itself is dragged out; the side walls stretch live; one undo step takes it back.
  assert.equal(await page.locator('.room-grip').count(),0,'a selected wall shows no grip, only its corners');
  const from={x:at.x,y:at.y};
  const undoBefore=Number(await el('undo2').locator('small').textContent()||0);
  await page.mouse.move(from.x,from.y);await page.mouse.down();
  // The whole room is in view, smaller on a phone: a shorter drag there moves the wall as far.
  const step=phone?1.2:3;
  for(let i=1;i<=12;i++){ await page.mouse.move(from.x+i*step,from.y-i*step); await page.waitForTimeout(16); }
  const live=await page.locator('.room-label').allTextContents();
  await page.mouse.up();await page.waitForTimeout(300);
  assert.ok(live.length>=3,'while dragging, the walls it stretches show their lengths: '+live);
  const deeper=live.map(t=>parseFloat(t)).filter(n=>n>350);
  assert.ok(deeper.length>=2,'the side walls grew: '+live);
  assert.equal(Number(await el('undo2').locator('small').textContent()||0),undoBefore+1,'one undo step for the drag');
  await shot('wall-dragged');
  await tap(el('undo2'));
  assert.equal(Number(await el('undo2').locator('small').textContent()||0),undoBefore,'undone');

  // Door: added to the selected wall (refused there: the wardrobe stands in front), then exact sizes.
  // Undo selects the wardrobe again; the wall is where its grip was, just below the top edge.
  if(await context()!=='wall') { const back={x:from.x,y:from.y}; if(phone) await page.touchscreen.tap(back.x,back.y); else await page.mouse.click(back.x,back.y); await page.waitForTimeout(400); }
  await addToWall('openings','[data-add-room="door"]');
  assert.equal(await context(),'opening','the new door is selected');
  await tap(toolbar.locator('[data-action="opening-size"]'));
  const width=page.locator('[data-room-field="width"]');
  assert.equal(await width.isVisible(),true,'the Size fields open');
  await width.fill('70');await width.press('Enter');await page.waitForTimeout(300);
  assert.equal(await width.inputValue(),'70','the door is 70 cm wide');
  await shot('door-size');
  await page.keyboard.press('Escape');await page.waitForTimeout(200);
  await page.keyboard.press('Escape');await page.waitForTimeout(300);
  assert.equal(await context(),'studio','Escape closes the fields, then leaves the door');

  // Under stairs, from the user's photos: the wall's Ceiling choices, height pills dragged and typed, and a
  // wardrobe that fills the wall under the stairs.
  const count=async()=>Number(await el('undo2').locator('small').textContent()||0);
  const touchDrag=async(p,dx,dy)=>{ const t=await page.context().newCDPSession(page);
   await t.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y,id:5}]});
   for(let i=1;i<=10;i++){ await t.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x+dx*i/10,y:p.y+dy*i/10,id:5}]}); await page.waitForTimeout(20); }
   await t.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await t.detach(); await page.waitForTimeout(400); };
  const mouseDrag=async(p,dx,dy)=>{ await page.mouse.move(p.x,p.y); await page.mouse.down(); for(let i=1;i<=10;i++){ await page.mouse.move(p.x+dx*i/10,p.y+dy*i/10); await page.waitForTimeout(20); } await page.mouse.up(); await page.waitForTimeout(400); };
  const drag=phone?touchDrag:mouseDrag;
  await openRoom('under-stairs');
  const stairs={x:box.x+box.width*view.stairs[0],y:box.y+box.height*view.stairs[1]};
  if(phone) await page.touchscreen.tap(stairs.x,stairs.y); else await page.mouse.click(stairs.x,stairs.y);
  await page.waitForTimeout(500);
  assert.equal(await context(),'wall','the wall under the stairs is selected');
  await tap(toolbar.locator('[data-action="new"]'));
  await tap(el('pop2').locator('[data-wall-tab][data-category="ceilings"]'));
  assert.deepEqual(await el('pop2').locator('[data-add-ceiling]:visible').evaluateAll(es=>es.map(e=>e.dataset.addCeiling)),['stairs','landing','slope','box','pillar','boxing','stepped'],'the ceiling shapes to choose from');
  await tap(el('pop2').locator('[data-add-ceiling="landing"]'));
  await page.waitForTimeout(1300);
  assert.equal(await context(),'ceiling','the new ceiling is selected');
  // Its shape is drawn in Size: a grip for how far it reaches and one to lift its outer edge, and each level stretch's
  // height as a dimension line from the floor.
  // On a phone the Size sheet opens with the new ceiling; on a desktop it is a toolbar button.
  if(await page.locator('[data-editor-id="pop2"].show').count()) await tap(el('px'));
  const sizeButton=toolbar.locator('[data-action="ceiling-size"]');
  if(await sizeButton.isVisible()) { await tap(sizeButton); await page.waitForTimeout(400); }
  const heights=async()=>(await page.locator('.room-label').allTextContents()).filter(t=>/^\d/.test(t));
  const grips=page.locator('.room-grip');
  assert.equal(await grips.count(),2,'a grip to reach in or out and one to lift the outer edge');
  assert.deepEqual(await heights(),['205 cm','100 cm'],'one height per level stretch: the landing and the low end');
  await shot('ceiling');
  const grip=await grips.nth(1).boundingBox(), before=await count();
  await drag({x:grip.x+grip.width/2,y:grip.y+grip.height/2},0,-40);
  const lifted=await heights();
  assert.ok(parseFloat(lifted[1])>100,'dragging the grip up lifted the outer edge: '+lifted);
  assert.equal(await count(),before+1,'one undo step for the drag');
  await tap(page.locator('.room-grip').nth(1));
  const typed=page.locator('[data-shape-field="outer"]');
  assert.equal(await typed.evaluate(e=>e.getRootNode().activeElement===e),true,'tapping the grip opens the outer edge height, ready to type');
  await typed.fill('120');await typed.press('Enter');await page.waitForTimeout(300);
  assert.equal((await heights())[1],'120 cm','typed');
  await page.keyboard.press('Escape');await page.waitForTimeout(200);
  await page.keyboard.press('Escape');await page.waitForTimeout(300);
  await openRoom('under-stairs');
  // A wardrobe comes from Add furniture in the Furniture view; the wall the view faces decides where it stands.
  await tap(page.locator('button[data-view-mode="furniture"]:visible')); await page.waitForTimeout(800);
  await tap(el('add-furniture-btn')); await tap(el('pop2').locator('[data-fc-category="wardrobe"]'));
  await tap(el('pop2').locator('.mobile-add-products [data-add-shape="regular"]'));
  await page.waitForTimeout(1200);
  assert.equal(await context(),'wardrobe','the new wardrobe is selected');
  await shot('wardrobe-under-stairs');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('studio '+view.name+' ok');
 }
 // Two wardrobes facing each other: adding to one must not show the back of the other.
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/editor.html');
 await page.locator('[data-editor-id="add-furniture-btn"]').waitFor();
 await page.evaluate(async()=>{
  const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts'); const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts'); const platform = studioContext(platformCatalog());
  const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
  const root=document.createElement('div'); root.style.cssText='position:absolute;inset:0'; document.getElementById('editor-root').replaceWith(root);
  mountEditor({ ...platformMount(), root, initialScene: { activeWardrobe: 1, nextWardrobeId: 3, wardrobes: [
   { id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state: createEditorState(platform) },
   { id: 2, name: 'Wardrobe 2', x: 0, y: 0, z: 150, angle: 180, state: createEditorState(platform) }] } });
 });
 await page.waitForTimeout(800);
 // Nothing is selected yet: tap Wardrobe 1, whose top shows above Wardrobe 2's back, then add to it.
 await page.touchscreen.tap(200,330); await page.waitForTimeout(600);
 assert.equal(await page.locator('[data-editor-id="toolbar"]').getAttribute('data-context'),'wardrobe','Wardrobe 1 is selected');
 await page.locator('[data-editor-id="toolbar"] [data-action="add-item"]').tap();await page.waitForTimeout(1500);
 const hidden=await page.locator('[data-editor-id="view"]').getAttribute('data-hidden-wardrobes');
 assert.equal(hidden,'2','the wardrobe in front steps aside: '+hidden);
 await page.screenshot({path:path.join(shots,'studio-facing-wardrobes-phone.jpg')});
 assert.deepEqual(errors,[]);
 console.log('facing wardrobes ok');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
