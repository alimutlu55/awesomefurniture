const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {deflateRawSync}=require('node:zlib');
const root=require('node:path').resolve(__dirname,'..');
const {createEditorState}=require(root+'/src/furniture/application/projects/editor-state.ts');
const { studioContext } = require(root+'/src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require(root+'/src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
const {rectangleStudio}=require(root+'/src/design/domain/studio/studio-templates.ts');
const {createEditorMapper}=require(root+'/src/saving/application/editor-mapper.ts');
const {createProject}=require(root+'/src/design/domain/project/project.ts');
const {createProjectCodec}=require(root+'/src/saving/infrastructure/serialization/project-codec.ts');
const {sceneToProject}=createEditorMapper({studioCtx:platform}),{serializeProject}=createProjectCodec({studioCtx:platform});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const width of [375,1440]){
  const page=await browser.newPage({viewport:{width,height:1000},hasTouch:true,isMobile:width===375,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('wardrobeForge.lengthUnit','mm'));
  await page.route('https://*.supabase.co/**',r=>r.fulfill({status:400,body:'{}'}));
  const state={...createEditorState(platform),w:217.4,h:230,d:60,n:1};
  const scene={studio:rectangleStudio(218.2,300,300),wardrobes:[{id:1,name:'Precision test',x:-0.3,y:0,z:30,angle:0,state}],activeWardrobe:1,nextWardrobeId:2};
  const project=sceneToProject(createProject('width-gap-test','Width gap test'),scene);
  const packed=deflateRawSync(serializeProject(project)).toString('base64url');
  await page.goto((process.env.MOBILE_TEST_URL||'http://127.0.0.1:4180')+'/#design='+packed);
  const el=id=>page.locator(`[data-editor-id="${id}"]`);
  await el('add-furniture-btn').waitFor();
  const before=await page.evaluate(()=>window.furnidraw.describe());
  assert.equal(before.wardrobes[0].width,217.4);
  assert.ok(Math.abs(before.wardrobes[0].gaps.left+before.wardrobes[0].gaps.right-.8)<.001);
  const view=await el('view').boundingBox();await page.mouse.click(view.x+view.width/2,view.y+view.height*.45);
  await el('toolbar').locator('[data-action="resize"]').click();
  // A wardrobe's Size is its drawing; between two walls it offers to fit it there (fill-commands.ts):
  // a carcass that goes in, and a filler strip at each wall.
  const field=page.locator('[data-shape-field="width"]');await field.waitFor({state:'visible'});
  assert.equal(await field.inputValue(),'2174');
  const fit=el('fit-walls');
  assert.equal((await fit.textContent()).trim(),'Fit between walls · 2182 mm');
  await fit.click();await page.waitForTimeout(200);
  assert.equal(await field.inputValue(),'2082');
  const after=await page.evaluate(()=>window.furnidraw.describe());
  assert.equal(after.wardrobes[0].width,208.2);assert.deepEqual(after.wardrobes[0].strips,{left:5,right:5});
  await page.screenshot({path:`/tmp/wardrobe-slider-boundary-${width}.png`});
  await el('c').focus();await page.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await page.evaluate(()=>window.furnidraw.describe()),before);
  assert.deepEqual(errors,[]);
  console.log(`PASS ${width}px: Fit between walls leaves a strip at each wall of the 2182 mm, Undo restores width and pose.`);
  await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
