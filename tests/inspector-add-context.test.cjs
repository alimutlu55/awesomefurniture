const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInspectorPanels } = require('../src/editor/presentation/inspector-panels.js');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { createWardrobeGeometry } = require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');

const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
function fixture(width=375) {
 const nodes = new Map();
 const $ = id => {
  if (!nodes.has(id)) {
   const classes = new Set();
   nodes.set(id, {dataset:{},style:{},hidden:true,scrollTop:0,
    classList:{add:(...keys)=>keys.forEach(k=>classes.add(k)),remove:(...keys)=>keys.forEach(k=>classes.delete(k)),contains:k=>classes.has(k),toggle:(k,on)=>on?classes.add(k):classes.delete(k)},
    setAttribute(){},querySelector:selector=>$(id+selector),
    getBoundingClientRect:()=>({width:1000,height:800}),
    getRootNode:()=>({querySelectorAll:()=>[]})});
  }
  return nodes.get(id);
 };
 const state = createEditorState(platform), selectionState = {popMin:true,addKey:null};
 const piece={state,chosen:nothingChosen()}, model = {activeCabinet:()=>piece};
 const geometry = createWardrobeGeometry(PLATFORM_STUDIO, ()=>state);
 const renders=[],frames=[],releases=[],opened=[];
 const cameraState={vz:1.4,vzT:1.4};
 const panels=createInspectorPanels({studioCtx: PLATFORM_STUDIO, dom:{width,$,document:{querySelector:$}},geometry,model,resources:{},cameraState,
  camera:{frameBox:()=>frames.push('box'),frameScene:()=>frames.push('scene'),frameWardrobe:()=>frames.push('wardrobe'),camRelease:()=>releases.push(true)},selectionState,
  callbacks:{hidePop:()=>['#pop2','#pop3','#pop4'].forEach(id=>$(id).classList.remove('show')),
   renderAddChoices:()=>{selectionState.addKey=0;renders.push($('#pop2').dataset.addContext);},itemUI(){},dividerUI(){},openDoors:still=>opened.push(still)}});
 return {$,piece,selectionState,opened,renders,panels,frames,releases,cameraState};
}

for(const width of [375,844,1440])for(const id of ['#pop3','#pop4'])test(`${width}px: opening ${id} Resize preserves zoom and releases automatic framing`,()=>{
 const f=fixture(width);
 f.panels.showPop(null,id,'resize');
 assert.equal(f.$(id).classList.contains('show'),true);
 assert.equal(f.$(id).dataset.contextSection,'resize');
 assert.equal(f.frames.length,0);
 assert.equal(f.releases.length,1,'canvas resizing must not restart the previous camera fit');
 assert.equal(f.cameraState.vzT,1.4,'opening the Size panel retains the current zoom');
});

test('the Add panel tells the free height of the space that was tapped, not of the highest one',()=>{
 const f=fixture(), {state}=f.piece;
 state.dividers=[{i:0,orientation:'horizontal',x0:0,x1:state.w,y:60}];
 const [low,high]=createWardrobeGeometry(PLATFORM_STUDIO,()=>state).sectionSpaces(0).sort((a,b)=>a.y0-b.y0), told=space=>{
  f.piece.chosen={...nothingChosen(),space:space&&{i:0,x:(space.x0+space.x1)/2,y:(space.y0+space.y1)/2}};
  f.panels.showPop(null,'#pop2');
  return Number(/H ([\d.]+)/.exec(f.$('#section-meta').textContent)[1]);
 };
 assert.ok(high.h>low.h+10);
 assert.ok(Math.abs(told(low)-low.h-low.foot)<.06);
 assert.ok(Math.abs(told(high)-high.h)<.06);
 assert.equal(told(null),told(high),'with no space chosen: the highest');
});

test('opening Add item expands a collapsed inspector and clears furniture catalogue context',()=>{
 const f=fixture();
 f.panels.showPop(null,'#pop2','wardrobe');
 assert.equal(f.$('#pop2').dataset.addContext,'wardrobe');
 f.selectionState.popMin=true;
 f.panels.showPop(null,'#pop2');
 assert.equal(f.selectionState.popMin,false);
 assert.equal(f.$('#pop2').classList.contains('min'),false);
 assert.equal(f.$('#pop2').dataset.addContext,undefined);
 assert.equal(f.$('#ptitle').textContent,'Add fitting');
 assert.deepEqual(f.renders,['wardrobe',undefined]);
});

for(const width of [375,844,1440])test(`${width}px: Add item and passive item selection preserve camera view across screen sizes`,()=>{
 const f=fixture(width);
 f.panels.showPop(null,'#pop2');
 f.panels.showPop(null,'#pop3');
 f.panels.showPop(null,'#pop4');
 assert.equal(f.frames.length,0);
 assert.equal(f.releases.length,3);
});

test('returning from item editing opens fittings instead of a stale scene catalogue',()=>{
 const f=fixture();
 f.$('#pop2').dataset.addContext='furniture';
 f.$('#pop3').classList.add('show');
 f.panels.swapPop('#pop2');
 assert.equal(f.$('#pop3').classList.contains('show'),false);
 assert.equal(f.$('#pop2').classList.contains('show'),true);
 assert.equal(f.$('#pop2').dataset.addContext,undefined);
 assert.equal(f.selectionState.popMin,false);
 assert.equal(f.$('#ptitle').textContent,'Add fitting');
 assert.deepEqual(f.renders,[undefined]);
});

test('Add fitting opens the doors of the piece; adding to the scene and item panels leave them',()=>{
 const f=fixture();
 for(const context of ['furniture','room','fixtures'])f.panels.showPop(null,'#pop2',context);
 f.panels.showPop(null,'#pop3','resize');
 assert.equal(f.opened.length,0);
 f.panels.showPop(null,'#pop2');
 assert.equal(f.opened.length,1);
 assert.equal(f.opened[0](),true,'kept open while the fittings are shown');
 f.panels.showPop(null,'#pop2','furniture');
 assert.equal(f.opened[0](),false);
});
