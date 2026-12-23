const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createEditorState}=require('../src/furniture/application/projects/editor-state.ts');
const {createWardrobeGeometry}=require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const {createDesignCommands}=require('../src/planner/application/commands/design-commands.ts');
const {createItemResize}=require('../src/editor/presentation/item-resize.js');
const {editsOf}=require('./helpers/edits.ts');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');

const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
function fixture(){
 let state={...createEditorState(platform),product:'kitchen',unit:'upper',w:60,h:42,d:58,n:1,wt:[100],
  secs:[[{k:'flap',h:38}]],dividers:[]};
 const piece={get state(){return state;},chosen:{...nothingChosen(),item:0}},scene={wardrobes:[piece],activeWardrobe:1};
 const model={scene,activeCabinet:()=>piece,snapshot:()=>JSON.stringify(scene),restore:s=>{state=JSON.parse(s).wardrobes[0].state;}};
 const geometry=createWardrobeGeometry(PLATFORM_STUDIO, ()=>state);
 const commands=createDesignCommands(PLATFORM_STUDIO, ()=>piece, {}, { fittings: undefined, items: platform, limits: platform.limits });
 const {history,changes}=editsOf(model),shellState={G:{}};
 const resize=createItemResize({studioCtx: PLATFORM_STUDIO, model,geometry,commands,history,changes,shellState,inspector:{itemUI(){}}});
 return {model,geometry,commands,history,changes,shellState,resize,item:()=>state.secs[0][0]};
}

test('typed 38.2 cm uses the 0.4 cm available above a 38 cm lift-up flap, and Undo restores it',()=>{
 const f=fixture();
 assert.ok(Math.abs(f.geometry.itemGeom(0,0).freeTop-.4)<1e-9);
 f.resize.setManualItemSize('top',38.2);
 assert.equal(f.item().h,38.2);
 assert.ok(Math.abs(f.geometry.itemGeom(0,0).freeTop-.2)<1e-9);
 assert.equal(f.history.undo(),true);assert.equal(f.item().h,38);
 assert.equal(f.history.redo(),true);assert.equal(f.item().h,38.2);
 f.resize.setManualItemSize('top',39);
 assert.ok(Math.abs(f.item().h-38.4)<1e-9,'growth still stops under the top board');
});

test('typed decimal width keeps the anchored edge and the neighbouring fitting clear',()=>{
 const f=fixture();
 f.item().w=30;f.item().x=0;
 f.model.activeCabinet().state.secs[0].push({k:'flap',h:38,w:20,x:36.4,y:0});
 f.resize.setManualItemSize('right',36.2);
 assert.equal(f.item().w,36.2);assert.equal(f.item().x,0);
 f.resize.setManualItemSize('right',40);
 assert.ok(Math.abs(f.item().w-36.4)<1e-9,'width cannot overlap its neighbour');
});

test('fitting commands preserve tenths and reject non-finite sizes',()=>{
 const f=fixture();
 f.commands.setItemH(38.2);assert.equal(f.item().h,38.2);
 f.commands.setItemW(56.2);assert.equal(f.item().w,56.2);
 const before=f.model.snapshot();
 for(const value of [NaN,Infinity,-Infinity]){f.commands.setItemH(value);f.commands.setItemW(value);}
 assert.equal(f.model.snapshot(),before);
});

test('whoever is told of a size set by hand sees that it was set by hand',()=>{
 const f=fixture(),seen=[]; f.changes.listen(()=>{seen.push(f.shellState.G.tune);});
 f.resize.setManualItemSize('top',38.2);
 assert.deepEqual(seen,[1]);
});
