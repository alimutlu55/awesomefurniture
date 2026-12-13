const {chromium}=require(process.env.PLAYWRIGHT || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try { for(const [width,height] of (process.env.TOOLBAR_WIDTH ? [[Number(process.env.TOOLBAR_WIDTH),Number(process.env.TOOLBAR_HEIGHT || 900)]] : process.env.TOOLBAR_LANDSCAPE ? [[844,390]] : [[320,568],[390,844],[430,932],[768,1024],[844,390]])) {
  const page=await browser.newPage({viewport:{width,height},isMobile:width<=900,hasTouch:width<=900,reducedMotion:'reduce'});
  page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const base=process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
  // Technical drawings are charged per design (a pass on the saved design): a check whose design is never saved (no
  // Supabase from a check's browser) has no design id, and the dev server refuses the charge. This check is about the
  // toolbar, so the charge is answered as a free trial would be; credits have their own tests (credits.test.ts).
  await page.route('**/api/credits/spend',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({charge:'free',cost:0,balance:0,passExpiresAt:null})}));
  // New projects start without furniture: load one wardrobe to work on.
  await page.goto(base+'/#spec='+encodeURIComponent(JSON.stringify({specVersion:1,wardrobes:[{width:200,height:230,depth:60}]})));
  const el=id=>page.locator(`[data-editor-id="${id}"]`);
  await el('add-furniture-btn').waitFor();
  const toolbar=el('toolbar');
  const checkEditingRatio=async (id,drawerRatio)=>{
   const sheet=await el(id).boundingBox(),view=await el('view').boundingBox();
   assert.ok(Math.abs(sheet.height-height*drawerRatio)<1,'Incorrect drawer ratio: '+JSON.stringify(sheet));
   assert.ok(Math.abs(view.height-height*(1-drawerRatio))<1,'Incorrect model ratio: '+JSON.stringify(view));
   assert.ok(Math.abs(view.y+view.height-sheet.y)<1,'Model and drawer meet without overlap or a gap');
  };
  const checkKeyboardSplit=async(field,ratio=.5)=>{
   await field.focus();
   const keyboardHeight=Math.min(300,height-150);
   await page.evaluate(visibleHeight=>{
    Object.defineProperty(window,'innerHeight',{configurable:true,get:()=>visibleHeight});
    Object.defineProperty(window.visualViewport,'height',{configurable:true,get:()=>visibleHeight});
    Object.defineProperty(window.visualViewport,'offsetTop',{configurable:true,get:()=>110});
    window.visualViewport.dispatchEvent(new Event('resize'));
   },keyboardHeight);
   // Focus and sheet styling settle on animation frames; sample the visible keyboard state, not a fixed delay.
   await page.waitForFunction(()=>{
    const host=document.querySelector('#editor-root'),root=host?.shadowRoot;
    const app=root?.querySelector('[data-editor-id="app"]'),sheet=root?.activeElement?.closest('.mobile-bottom-sheet');
    return host?.hasAttribute('data-keyboard-open') && app && sheet
     && getComputedStyle(app).backgroundImage==='none'
     && getComputedStyle(app).backgroundColor===getComputedStyle(sheet).backgroundColor;
   },null,{timeout:3000});
   assert.equal(await field.evaluate(e=>e.getRootNode().activeElement===e),true);
   assert.equal(await toolbar.isVisible(),false,'Keyboard preserves focused input and hides toolbar');
   const editorBox=await page.locator('#editor-root').boundingBox(),inputBox=await field.boundingBox();
   const keyboardSheet=await field.locator('xpath=ancestor::*[contains(@class,"mobile-bottom-sheet")][1]').boundingBox(),keyboardView=await el('view').boundingBox();
   assert.equal(await el('view').isVisible(),true,'Keyboard keeps the model visible');
   const backdrop=await el('app').evaluate(e=>({image:getComputedStyle(e).backgroundImage,color:getComputedStyle(e).backgroundColor}));
   assert.equal(backdrop.image,'none','Keyboard editing has no separate gray backdrop');
   assert.equal(backdrop.color,await field.locator('xpath=ancestor::*[contains(@class,"mobile-bottom-sheet")][1]').evaluate(e=>getComputedStyle(e).backgroundColor),'Exposed scene background matches the drawer');
   const canvasBox=await el('c').boundingBox();
   assert.ok(Math.abs(canvasBox.height-keyboardView.height)<1,'Canvas fills the preview without a blank strip');
   assert.ok(Math.abs(keyboardSheet.height-editorBox.height*ratio)<1,'Size drawer retains its split with keyboard open');
   assert.ok(Math.abs(keyboardView.height-editorBox.height*(1-ratio))<1,'Model retains its split with keyboard open');
   assert.ok(Math.abs(keyboardView.y+keyboardView.height-keyboardSheet.y)<1,'Model and size drawer meet above keyboard');
   assert.ok(inputBox.y>=keyboardSheet.y && inputBox.y+inputBox.height<=keyboardSheet.y+keyboardSheet.height,'Focused input scrolls inside the drawer');
   assert.ok(inputBox.y>=editorBox.y && inputBox.y+inputBox.height<=editorBox.y+editorBox.height,'Depth stays above keyboard');
   await page.locator('#editor-root').screenshot({path:'/tmp/wardrobe-keyboard-'+width+'-'+await field.getAttribute('data-editor-id')+'.png'});
   await field.blur();
   await page.evaluate(()=>{delete window.innerHeight;delete window.visualViewport.height;delete window.visualViewport.offsetTop;window.visualViewport.dispatchEvent(new Event('resize'));});
   await page.waitForTimeout(100);
   assert.ok(Math.abs((await el('view').boundingBox()).height-height*(1-ratio))<1,'Dismissing keyboard restores the regular size split');
  };
  const selected=async()=>{
   const box=await el('view').boundingBox();
   await page.mouse.click(box.x+box.width/2,box.y+box.height*.45);
   await page.waitForTimeout(350);
  };
  {
   assert.equal(await el('props-btn').isVisible(),false);
   assert.equal(await toolbar.getAttribute('data-context'),'none');
   // Nothing selected: Add opens a tab per kind of furniture. Auto design is in a selected wardrobe's More menu.
   assert.equal(await el('launch-wizard').isVisible(),false);
   assert.equal(await el('add-furniture-btn').isVisible(),true);
   const checkActionSlots=async()=>{
    const buttons=await toolbar.locator('button.tb:visible').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,width:r.width};}));
    assert.ok(buttons.length>=3);
    for(let i=1;i<buttons.length;i++){
     // A phone's bar shares its width out in equal slots; a wide screen's floats in the middle, each tool at its own width
     // with the bar's gap between them and a divider before history: there no tool may overlap the one before it.
     if(width>900){ assert.ok(buttons[i].x>=buttons[i-1].x+buttons[i-1].width-.5,'Tools do not overlap: '+JSON.stringify(buttons)); continue; }
     assert.ok(Math.abs(buttons[i].width-buttons[0].width)<1,'Every visible action gets an equal-width slot: '+JSON.stringify(buttons));
     assert.ok(Math.abs(buttons[i].x-(buttons[i-1].x+buttons[i-1].width))<1,'No unused spacer between actions');
    }
    assert.deepEqual(await toolbar.locator('button.tb:visible').evaluateAll(es=>es.slice(-2).map(e=>e.dataset.editorId)),['undo2','redo2'],'History occupies the last two slots');
   };
   await checkActionSlots();
   await selected();
   assert.equal(await toolbar.getAttribute('data-context'),'wardrobe');
   // A wide screen keeps Auto design on the bar; a phone's compact bar folds it into More.
   assert.deepEqual(await toolbar.locator('.contextual-actions [data-action]').evaluateAll(es=>es.map(e=>e.dataset.action)),[...(width>900?['auto']:[]),'resize','add-item','handles','fronts','sketch','make','drawings','more']);
   assert.equal(await page.locator('.lbl.add').isVisible(),true,'First tap shows internal Add item');
   await toolbar.locator('[data-action="add-item"]').click();
   assert.equal(await el('pop2').isVisible(),true,'Add item opens the fitting catalogue');
   assert.equal(await el('pop2').getAttribute('data-add-context'),null,'The catalogue adds to the selected furniture');
   await el('px').click();
   if(width<=900) assert.equal(await toolbar.locator('[data-action="auto"]').count(),0,'Auto design leaves the compact toolbar');
   // On a narrow phone Drawings may be folded into More: it is opened from there, and focus comes back to More. The bar
   // folds again once the catalogue has closed: let it settle first.
   await page.waitForTimeout(350);
   const folded=!await toolbar.locator('[data-action="drawings"]').isVisible();
   const shortcut=folded?toolbar.locator('.contextual-actions [data-action="more"]'):toolbar.locator('[data-action="drawings"]');
   await shortcut.click();
   if(folded) await page.locator('.contextual-popover [data-action="drawings"]').click();
   const drawings=page.getByRole('dialog',{name:'Technical drawings'});
   await drawings.getByRole('img',{name:'1 Plan',exact:true}).waitFor();
   await drawings.getByRole('button',{name:'Close technical drawings'}).click();
   const focused=await toolbar.evaluate(t=>{const a=t.getRootNode().activeElement;return a?a.outerHTML.slice(0,160):'none';});
   assert.equal(await shortcut.evaluate(e=>e.getRootNode().activeElement===e),true,'Drawings restores focus to its shortcut, not '+focused);
   if(width===390) await page.screenshot({path:'/tmp/contextual-selected.png'});
   await checkActionSlots();
   if(width>900){
    // A wide screen: the piece's More (Auto design stays on the bar), then the sheet checks below stop here, since they
    // measure a phone's bottom sheets, handles and keyboard (check-desktop-regression.cjs covers the wide panels).
    await toolbar.locator('.contextual-actions [data-action="more"]').click();
    // Open / close is there on every piece (D7), blocked with its reason where nothing opens (this open wardrobe).
    assert.deepEqual(await page.locator('.contextual-popover button').evaluateAll(es=>es.map(e=>e.dataset.action)),['open-fronts','duplicate','reset','remove']);
    assert.equal(await page.locator('.contextual-popover [data-action="open-fronts"]').getAttribute('data-blocked'),'Nothing on it opens');
    assert.deepEqual(errors,[],'No page errors');
    console.log(`Contextual toolbar passed at ${width}×${height} (wide: bar, Drawings and More; the phone sheets are not checked here)`);
    await page.close();
    continue;
   }
   await toolbar.locator('[data-action="resize"]').click();await page.waitForTimeout(320);
   await checkEditingRatio('left',.5);
   // The safe-area inset belongs inside the drawer, rather than taking model space twice.
   await el('app').evaluate(e=>e.style.setProperty('--safe-bottom','34px'));
   await page.waitForTimeout(320);await checkEditingRatio('left',.5);
   await el('app').evaluate(e=>e.style.removeProperty('--safe-bottom'));
   await page.waitForTimeout(320);
   assert.equal(await toolbar.isVisible(),false,'Properties take over the toolbar');
   for (const id of ['view-modes','topright','topleft']) assert.equal(await el(id).isVisible(),false,'Resize hides '+id);
   // Leave focused editing before opening another global surface.
   await page.keyboard.press('Escape');await page.waitForTimeout(350);
   for (const id of ['view-modes','topright']) assert.equal(await el(id).isVisible(),true,'Closing restores '+id);
   await el('menu-btn').click(); await el('fitchip').click();
   assert.equal(await el('left').isVisible(),false,'Storage opens after properties close');
   assert.equal(await el('plan-panel').isVisible(),true);
   assert.equal(await toolbar.isVisible(),false);
   await el('menu-btn').click();
   assert.equal(await el('plan-panel').isVisible(),false,'Menu replaces storage');
   assert.equal(await el('menu').isVisible(),true);
   await el('menu-btn').click();
   assert.equal(await toolbar.isVisible(),true);
   await toolbar.locator('[data-action="resize"]').click();await page.waitForTimeout(320);
   assert.equal(await el('left').isVisible(),true);
   assert.equal(await el('w').isVisible(),false,'Legacy wardrobe size controls are hidden');
   assert.equal(await el('section-row').isVisible(),true,'Sections belongs to Size');
   const drawing=el('wardrobe-size-drawing');
   assert.equal(await drawing.locator('.surface-shape-svg').isVisible(),true);
   assert.equal(await el('left').locator('input[type="range"]:visible').count(),0,'The shared drawing has no duplicate sliders');
   await checkKeyboardSplit(drawing.locator('[data-shape-field="depth"]'));
   assert.equal(await el('left').evaluate(e=>getComputedStyle(e).animationName),'none');
   const closeProperties=async()=>{
    await el('left').locator('.mobile-sheet-handle').evaluate(e=>{
     const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
     for(const [type,dy] of [['touchstart',0],['touchmove',90],['touchend',90]]){
      const touch=new Touch({identifier:1,target:e,clientX:x,clientY:y+dy});
      e.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[touch],changedTouches:[touch]}));
     }
    });
    await page.waitForTimeout(350);
    await toolbar.waitFor({state:'visible',timeout:10000});
    assert.equal(await toolbar.isVisible(),true,'Closing restores contextual actions');
   };
   await closeProperties();
   await toolbar.locator('[data-action="resize"]').click();await page.waitForTimeout(320);
   assert.equal(await el('left').locator('[data-size-tab]').count(),0,'Size has no separate Shape tab');
   assert.equal(await el('shape-templates').isVisible(),false,'Size removes the legacy templates');
   assert.equal(await drawing.locator('.surface-shape-svg').isVisible(),true,'Size opens the shared drawing editor');
   assert.equal(await el('view-modes').isVisible(),false,'Shape hides mode switching');
   assert.equal(await el('topright').isVisible(),false,'Shape hides Storage and Menu');
   assert.equal(await el('left').isVisible(),true,'Shape controls remain available');
   await checkEditingRatio('left',.5);
   if(width===390) await page.screenshot({path:'/tmp/focused-shape-mobile.png'});
   await closeProperties();
   assert.equal(await el('view-modes').isVisible(),true,'Leaving Shape restores mode switching');
   assert.equal(await el('topright').isVisible(),true,'Leaving Shape restores Storage and Menu');
   // More: the tools the bar folded into it first, then Auto design (a phone's bar folds it), then the piece's own: Open /
   // close (on every piece, D7; blocked, saying why, where nothing opens, as on this open wardrobe: check-open-doors.cjs
   // opens pieces that have fronts), Duplicate, Reset, Remove.
   const foldedTools=await toolbar.locator('.contextual-actions [data-folded]').evaluateAll(es=>es.map(e=>e.dataset.action));
   await toolbar.locator('.contextual-actions [data-action="more"]').click();
   assert.deepEqual(await page.locator('.contextual-popover button').evaluateAll(es=>es.map(e=>e.dataset.action)),[...foldedTools,'auto','open-fronts','duplicate','reset','remove']);
   assert.ok(await page.locator('.contextual-popover [data-action="open-fronts"]').isDisabled(),'Nothing of this piece opens: Open / close is disabled');
   assert.equal(await page.locator('.contextual-popover [data-action="open-fronts"]').getAttribute('data-blocked'),'Nothing on it opens');
   if(foldedTools.includes('fronts')) await page.locator('.contextual-popover [data-action="fronts"]').click();
   else {await page.keyboard.press('Escape');await toolbar.locator('[data-action="fronts"]').click();}await page.waitForTimeout(320);
   assert.equal(await el('fins').isVisible(),true,'Finish shows the finish');
   await page.locator('.lbl.add').click();await page.waitForTimeout(320);
   assert.equal(await el('left').isVisible(),false,'Adding replaces properties');
   assert.equal(await el('pop2').isVisible(),true);
   assert.equal(await toolbar.isVisible(),false,'Add item replaces the action bar');
   const panelBox=await el('pop2').boundingBox();
   assert.ok(Math.abs(panelBox.y+panelBox.height-height)<1,'Panel uses the bottom space released by the toolbar');
   // Add through the existing domain command and select the new internal item.
   await el('pop2').locator('[data-m="short"]').first().click();await page.waitForTimeout(400);
   selection: for(const y of [.6,.55,.65,.5,.75,.8,.4,.3,.9]) for(const x of [.35,.45,.5,.6,.65]) {
    if(!await el('pop2').isVisible()) {
     const empty=await el('view').boundingBox();
     await page.mouse.click(empty.x+8,empty.y+empty.height*.7);
     await selected();
     await page.locator('.lbl.add').click();await page.waitForTimeout(350);
    }
    const view=await el('view').boundingBox();
    for(let tap=0;tap<2;tap++) {
     await page.mouse.click(view.x+view.width*x,view.y+view.height*y);
     if(await toolbar.getAttribute('data-context')==='item' && !await el('pop2').isVisible()) break selection;
    }
   }
   await toolbar.waitFor({state:'visible',timeout:10000}); // Let the catalogue exit release the toolbar.
   assert.equal(await el('pop3').isVisible(),false,'Selecting an item does not open the old item sheet');
   assert.equal(await el('pop2').isVisible(),false,'Catalogue relinquishes the bottom surface');
   assert.equal(await toolbar.isVisible(),true,'Item contextual actions take over the bottom surface');
   // Select the inserted item through the scene's real hit testing.
   assert.equal(await toolbar.getAttribute('data-context'),'item');
   // A hanging rail has no front: Open, Hinge side and Material stay hidden.
   assert.deepEqual(await toolbar.locator('.contextual-actions [data-action]:not([hidden])').evaluateAll(es=>es.map(e=>e.dataset.action)),['resize','duplicate','remove','more']);
   await checkActionSlots();
   await toolbar.locator('[data-action="resize"]').click();
   await page.waitForTimeout(320);
   assert.equal(await el('pop3').isVisible(),true,'Item Resize opens the shared bottom sheet');
   await checkEditingRatio('pop3',.5);
   assert.equal(await el('topright').isVisible(),false,'Item resizing hides global controls');
   assert.equal(await toolbar.isVisible(),false,'Resize replaces the toolbar instead of stacking');
   assert.equal(await el('pop3').evaluate(e=>getComputedStyle(e).animationName),'none');
   const resizeBox=await el('pop3').boundingBox();
   assert.ok(Math.abs(resizeBox.y+resizeBox.height-height)<1,'Resize sheet is attached to the bottom in every orientation');
   assert.ok(Math.abs(resizeBox.width-width)<1,'Resize uses the same full-width sheet');
   if(width===390)await page.screenshot({path:'/tmp/contextual-resize-sheet.png'});
   assert.equal(await el('ih').isVisible(),true,'Resize reuses item height');
   assert.equal(await el('iw').isVisible(),true,'Resize reuses item width');
   await checkKeyboardSplit(el('ih'));
   assert.equal(await el('ipurpose').isVisible(),false,'Resize only exposes size controls');
   assert.equal(await el('ititle').textContent(),'Size');
   const fields=el('pop3').locator('.resize-field-control');
   assert.deepEqual(await fields.evaluateAll(es=>es.sort((a,b)=>a.getBoundingClientRect().y-b.getBoundingClientRect().y).map(e=>e.dataset.axis)),['width','height'],'Width and height use stacked rows');
   for(const field of await fields.all()){
    const row=await field.locator('label').boundingBox(),slider=await field.locator('input[type="range"]').boundingBox();
    assert.ok(slider.y>=row.y+row.height,'Each slider sits below its dimension row');
    assert.ok(slider.width>resizeBox.width-40,'Each slider spans the sheet content');
   }
   const itemHeight=Number(await el('ih').inputValue());
   await el('ih').fill(String(itemHeight-1));await el('ih').press('Tab');
   assert.equal(Number(await el('ih').inputValue()),itemHeight-1,'Existing resize command applies the new height');
   const heightSlider=el('pop3').locator('[data-axis="height"] input[type="range"]');
   await heightSlider.evaluate((e,value)=>{e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));},itemHeight-2);
   assert.equal(Number(await el('ih').inputValue()),itemHeight-2,'Slider previews the item size before release');
   await heightSlider.evaluate(e=>e.dispatchEvent(new Event('pointercancel',{bubbles:true})));
   assert.equal(Number(await el('ih').inputValue()),itemHeight-1,'Cancelling a slider drag restores the original size');
   await heightSlider.evaluate((e,value)=>{e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));e.value=String(value-.5);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},itemHeight-2);
   await el('pop3').locator('.mobile-sheet-handle').click();
   assert.equal(await el('pop3').getAttribute('data-sheet-position'),'expanded','Resize reuses the shared expand affordance');
   await el('ix').click();await page.waitForTimeout(350);
   assert.equal(await toolbar.isVisible(),true,'Closing resize restores item contextual actions');
   await el('undo2').click();
   await toolbar.locator('[data-action="resize"]').click();await page.waitForTimeout(320);
   assert.equal(Number(await el('ih').inputValue()),itemHeight-1,'One undo restores the whole slider drag');
   assert.equal(await el('pop3').getAttribute('data-sheet-position'),'compact','Each Resize opening uses the same initial sheet setting');
   await el('ix').click();await page.waitForTimeout(350);
   await toolbar.locator('.contextual-actions [data-action="more"]').click();
   assert.deepEqual(await page.locator('.contextual-popover button').allTextContents(),['Stores']);
   await page.locator('.contextual-popover button').filter({hasText:'Stores'}).click();
   assert.equal(await el('ipurpose').isVisible(),true,'Stores reuses the storage selector');
   assert.equal(await el('ih').isVisible(),false,'Stores only exposes storage controls');
   await page.keyboard.press('Escape');
   // Tap an empty corner to clear selection and restore external dimensions.
   const canvas=await el('view').boundingBox();
   await page.mouse.click(canvas.x+8,canvas.y+8);await page.waitForTimeout(350);
   assert.equal(await toolbar.getAttribute('data-context'),'none');
   assert.equal(await el('launch-wizard').isVisible(),false,'Auto design belongs to a selected wardrobe');
   await selected();
   assert.equal(await toolbar.getAttribute('data-context'),'wardrobe','Tapping the wardrobe selects it');
   await page.emulateMedia({reducedMotion:'no-preference'});
   await toolbar.locator('[data-action="more"]').click();
   await page.getByRole('menuitem',{name:'Auto design',exact:true}).click();
   await el('wizard').waitFor();
   await page.waitForTimeout(330);
   const sheet=el('wizard').locator('.wizard-shell'),box=await sheet.boundingBox();
   assert.ok(Math.abs(box.height-height*.85)<2,'Auto design opens at 85%');
   const exitCount=await el('close-wizard').evaluate(button=>{
    button.click();
    return button.getRootNode().querySelectorAll('[data-mobile-sheet-exit]').length;
   });
   assert.equal(exitCount,1,'Animated exit snapshot');
   await page.locator('[data-mobile-sheet-exit]').waitFor({state:'detached'});
   assert.equal(await page.locator('[data-mobile-sheet-exit]').count(),0,'Exit cleaned up');
   await page.screenshot({path:`/tmp/contextual-${width}.png`});
  }
  assert.deepEqual(errors,[]);console.log('PASS',width,height);await page.close();
 }} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
