const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { openEdit } = require('../src/editing/application/history/open-edit.ts');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {designFixture,gestureFixture}=require('./helpers/editor-fixture.cjs');
const {createWardrobeGeometry}=require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');
const context=createWardrobeGeometry(PLATFORM_STUDIO, ()=>({}));
const g={x0:12,x1:62,bayL:2,bw:100,w:50,h:30,y0:20,y1:50};
const resize=(edge,delta,neighbors=[])=>context.itemEdgeSize(g,edge,delta,neighbors,-1,25,15,40);
test('side resizing keeps opposite edge fixed and stops at bay walls',()=>{
 let q=resize('right',-15);assert.equal(q.w,35);assert.equal(q.x,10);
 q=resize('left',15);assert.equal(q.w,35);assert.equal(q.x,25);
 q=resize('left',-1000);assert.equal(q.x,0);assert.equal(q.w,60);
 q=resize('right',1000);assert.equal(q.x,10);assert.equal(q.w,90);
});
test('width resizing stops at touching neighbours without jumping through them',()=>{
 let q=resize('right',1000,[{x0:75,x1:100,y0:15,y1:40}]);assert.equal(q.w,65);
 q=resize('left',-1000,[{x0:0,x1:5,y0:30,y1:60}]);assert.equal(q.x,5);assert.equal(q.w,55);
 q=resize('right',1000,[{x0:75,x1:100,y0:50,y1:80}]);assert.equal(q.w,90);
});
test('resize clamps to module minimum and height clearance',()=>{
 assert.equal(resize('right',-1000).w,25);
 assert.equal(resize('left',1000).w,25);
 assert.equal(resize('top',1000).h,40);
 assert.equal(resize('top',-1000).h,15);
 assert.equal(resize('top',2.3).h,32.3);
});

test('a fitted item below its catalogue minimum can stay at its current height without jumping',()=>{
 const fitted={...g,h:12,y1:g.y0+12};
 const size=delta=>context.itemEdgeSize(fitted,'top',delta,[],-1,25,15,40).h;
 assert.equal(size(0),12); assert.equal(size(-10),12); assert.equal(size(1.2),13.2);
});

test('bottom resizing preserves fitted heights below the catalogue minimum and grows continuously',()=>{
 const fitted={...g,h:10,y1:g.y0+10};
 const size=delta=>context.itemEdgeSize(fitted,'bottom',delta,[],-1,25,15,30);
 assert.equal(size(0).h,10);
 assert.equal(size(10).h,10);
 assert.equal(size(-1.2).h,11.2);
});
function model(secs){
 const c=vm.createContext({S:{w:104,h:120,n:1,wt:[100],secs:[secs]},update(){},hist:[],redoH:[],G:{}});
 designFixture(c);
 return c;
}

function edgeGestureFixture(items,index=1,design={}){
 const c=model(items);Object.assign(c.S,{d:60,doors:'none',dividers:[],profile:{longDrop:160},proposal:null},design);c.chosen={...c.chosen,item:index};
 const {createItemResize}=require('../src/editor/presentation/item-resize.js');
 const history=[],interactionState={},labels={dataset:{}},kept={snapshot:()=>JSON.stringify(c.S),restore:s=>{c.S=JSON.parse(s)}};
 const handle={classList:{add(){},remove(){}},setPointerCapture(){},hasPointerCapture(){return false}};
 const api=createItemResize({studioCtx: PLATFORM_STUDIO, dom:{$:()=>labels},geometry:c,commands:c,
  model:{activeCabinet:()=>({state:c.S,chosen:c.chosen}),scene:{activeWardrobe:1},...kept},
  picking:{frontBlocks:()=>false,frontPoint:e=>({x:e.clientX/10,y:-e.clientY/10}),screenPoint:p=>({x:p.x*10,y:-p.y*10})},
  camera:{camRelease(){}},cameraState:{tgt:{y:0}},interactionState,
  history:{begin:()=>openEdit({model:kept,changedFrom:was=>was!==kept.snapshot(),checkpoint:was=>history.push(was),tell(){}})},changes:{together:deed=>deed()},shellState:{G:{}},inspector:{itemUI(){}},
  renderState:{Gr:{localToWorld:p=>p}},callbacks:{cancelMovement(){}}});
 const begin=(edge='bottom')=>api.beginItemEdgeResize({button:0,pointerId:1,pointerType:'touch',clientX:100,clientY:100,preventDefault(){},stopPropagation(){}},edge,handle);
 const move=delta=>api.moveItemEdgeResize({pointerId:1,clientX:100,clientY:100-delta*10});
 return {c,api,begin,move,history,interactionState};
}

test('bottom drag expands into the gap below, then the fitting under it gives way to its least height; it reverses and undoes',()=>{
 const {c,api,begin,move,history}=edgeGestureFixture([{k:'drawer',h:20,y:0},{k:'sdrawer',h:10,y:25},{k:'oven',h:60,y:35}]);
 const before=JSON.stringify(c.S),upper=c.itemGeom(0,2),top=c.itemGeom(0,1).y1;
 assert.equal(c.itemGeom(0,1).freeTop,0);
 begin(); move(-2);
 assert.equal(c.S.secs[0][1].h,12);
 assert.ok(Math.abs(c.itemGeom(0,1).y1-top)<1e-9);
 move(-100);
 // The 5 cm gap first, then the drawer under it gives way until this drawer is at its own most, 18 cm.
 assert.ok(Math.abs(c.S.secs[0][1].h-18)<1e-9);assert.ok(Math.abs(c.S.secs[0][1].y-17)<1e-9);
 assert.ok(Math.abs(c.S.secs[0][0].h-17)<1e-9,'the drawer under it is lower by what the edge took');
 assert.equal(c.itemGeom(0,2).y0,upper.y0);
 move(-2);assert.equal(c.S.secs[0][1].h,12);
 move(0);assert.equal(JSON.stringify(c.S),before,'returning to the start restores stacking intent');
 move(-3);api.finishItemEdgeResize();assert.equal(history.length,1);
 c.S=JSON.parse(history[0]);assert.equal(JSON.stringify(c.S),before);
});

test('bottom snapping cannot jump through a nearby fitting or shelf board',()=>{
 for(const board of [false,true]){
  const {c,api,begin,interactionState}=edgeGestureFixture([{k:'drawer',h:20,y:0},{k:'sdrawer',h:10,y:25},{k:'oven',h:60,y:35}],1,
   board?{dividers:[{i:0,orientation:'horizontal',x0:0,x1:100,y:21.1}]}:{});
  begin();const a=interactionState.itemEdgeGesture;
  const floor=board?22:20;
  // The other item's bottom is within the snap tolerance, but is through what is under this one.
  const invalid=c.interiorFloor()+floor-.3;
  a.snap.others=[{i:1,j:0,div:true,y0:invalid,y1:invalid+.1}];a.delta=invalid-a.g.y0;
  if(board)assert.equal(api.snapItemEdge(a),null,'a board never gives way: a candidate through it is unreachable');
  else{
   const through=api.snapItemEdge(a);assert.ok(through,'a fitting gives way: the candidate just inside it is reachable');
   assert.ok(Math.abs(through.target.y-(floor-.3))<1e-9);assert.deepEqual(through.target.others,[{index:0,h:19.7}]);
   a.lock=null;
  }
  a.snap.others=[{i:1,j:0,div:true,y0:c.interiorFloor()+floor,y1:c.interiorFloor()+floor+.1}];
  a.delta=c.interiorFloor()+floor-a.g.y0;
  const snap=api.snapItemEdge(a);assert.ok(snap);assert.ok(Math.abs(snap.target.y-floor)<1e-9);
  api.finishItemEdgeResize();
 }
});

test('snaps obey top and side constraints and their guides follow the resolved geometry',()=>{
 const {api,begin,interactionState,c}=edgeGestureFixture([
  {k:'drawer',h:10,w:10,x:0,y:25},{k:'sdrawer',h:10,w:30,x:15,y:25},
  {k:'drawer',h:10,w:10,x:50,y:25},{k:'oven',h:60,w:30,x:15,y:35}]);
 begin('top');let a=interactionState.itemEdgeGesture;
 a.snap.others=[{i:0,div:true,y0:a.g.y1+.2,y1:a.g.y1+.3}];a.delta=.2;
 const lifted=api.snapItemEdge(a);assert.ok(lifted,'the oven housing above gives way to its least height, so the candidate is reachable');
 assert.deepEqual(lifted.target.others,[{index:3,y:35.2,h:59.8}]);
 a.lock=null;a.snap.others=[{i:0,div:true,y0:a.g.y1+2.3,y1:a.g.y1+2.4}];a.delta=2.3;
 assert.equal(api.snapItemEdge(a),null,'past the least height of what is above there is no snap');
 api.finishItemEdgeResize();
 begin('right');a=interactionState.itemEdgeGesture;
 a.snap.others=[{i:0,div:true,x0:50.2,x1:50.3}];a.delta=50.2-(a.g.x1-a.g.bayL);
 assert.equal(api.snapItemEdge(a),null,'side snaps cannot pass through the neighbor');
 a.snap.others=[{i:0,div:true,x0:49.95,x1:50}];a.delta=49.95-(a.g.x1-a.g.bayL);
 const snap=api.snapItemEdge(a);assert.ok(snap);
 assert.ok(Math.abs(snap.guide.pos-(a.g.bayL+snap.target.x+snap.target.w))<1e-9,'guide uses the solver result after millimeter rounding');
 assert.equal(c.applyItemEdgeSize(a,snap.target),true);
 api.finishItemEdgeResize();
});

test('bottom resizing uses the actual base and overlapping supports in every bay, independent of item order',()=>{
 for(const design of [{},{product:'kitchen',unit:'upper'}])for(const bay of [0,1]){
  const {c}=edgeGestureFixture([],0,{...design,w:203.6,n:2,wt:[1,1],secs:[[],[]]});
  c.S.secs[bay]=[{k:'shelf',h:20,y:50,w:40,x:20},{k:'drawer',h:20,y:0,w:30,x:30},{k:'drawer',h:30,y:0,w:20,x:65}];
  const geom=c.itemGeom(bay,0),obstacles=c.resizeObstacles(bay);
  const target=c.itemEdgeSize(geom,'bottom',-1000,obstacles,0,25,15,65);
  // A drawer's least height is the piece's: 15 cm in a wardrobe, 10 cm in a kitchen unit (C4: the cutlery drawer's range).
  const least=design.product?10:15;
  assert.ok(Math.abs(target.y-least)<1e-9,'only the support it overlaps limits the bottom, at that support\'s least height');
  assert.ok(Math.abs(target.h-(70-least))<1e-9);assert.deepEqual(target.others,[{index:1,h:least}]);
  const base=c.itemEdgeSize(geom,'bottom',-1000,[obstacles[0]],0,25,15,100);
  assert.ok(Math.abs(base.y)<1e-9);assert.ok(Math.abs(base.h-70)<1e-9);
 }
});

test('top dragging and numeric height edits stop where the fitting above is at its least height',()=>{
 const {c,api,begin,move}=edgeGestureFixture([{k:'drawer',h:20,y:0},{k:'sdrawer',h:10,y:25},{k:'oven',h:60,y:35}]);
 // An oven housing is 58 to 60 cm: it gives 2 cm and no more.
 begin('top');move(10);api.finishItemEdgeResize();assert.equal(c.S.secs[0][1].h,12);
 assert.ok(Math.abs(c.S.secs[0][2].h-58)<1e-9);assert.ok(Math.abs(c.S.secs[0][2].y-37)<1e-9);
 api.setManualItemSize('top',17);assert.equal(c.S.secs[0][1].h,12);
 api.setManualItemSize('bottom',15);assert.ok(Math.abs(c.S.secs[0][1].h-15)<1e-9);assert.ok(Math.abs(c.S.secs[0][1].y-22)<1e-9);
});

test('every fitting kind uses downward clearance, then what the drawer under it gives, up to its own most height',()=>{
 const {FITTINGS}=require('../src/design/domain/wardrobe/fittings.ts');
 for(const def of FITTINGS){
  const {c}=edgeGestureFixture([],1,{h:600,w:200});
  const h=c.effectiveMin(def.key);
  c.S.secs=[[{k:'drawer',h:20,y:0},{k:def.key,h,y:25},{k:'shelf',h:20,y:25+h}]];
  const geom=c.itemGeom(0,1),layout=c.resizeObstacles(0);
  const target=c.itemEdgeSize(geom,'bottom',-1000,layout,1,c.itemMinW(c.S.secs[0][1]),h,def.max);
  // 5 cm of gap, then 5 cm more as the 20 cm drawer under it gives way to its least 15 cm.
  const growth=Math.max(0,Math.min(10,def.max-h));
  assert.ok(Math.abs(target.h-h-growth)<1e-9,def.key+': its own most height and the lower support');
  assert.ok(Math.abs(target.y+target.h-(25+h))<1e-9,def.key+': fixed top');
  assert.equal(c.applyItemEdgeSize({edge:'bottom',g:geom,section:0,index:1,original:c.S.secs[0],layout},target),true,def.key+': constrained target is committable');
 }
});
test('width resize retains the opposite edge and all existing vertical positions',()=>{
 const c=model([{k:'drawer',h:22},{k:'shelf',h:30}]);
 vm.runInContext(`const old=computeLayout(0);const g=itemGeom(0,0);applyItemEdgeSize({g,edge:'right',section:0,index:0,original:S.secs[0],layout:old},{w:50,x:0});`,c);
 assert.equal(c.S.secs[0][0].x,0);
 assert.equal(c.S.secs[0][0].w,50);
 assert.equal(c.S.secs[0][1].y,22);
});
test('invalid direct resize is rejected without changing any stored items',()=>{
 const c=model([{k:'drawer',h:22,w:50,x:0,y:0},{k:'drawer',h:22,w:50,x:50,y:0}]);
 const before=JSON.stringify(c.S.secs);
 const ok=vm.runInContext(`applyItemEdgeSize({g:itemGeom(0,0),edge:'right',section:0,index:0,original:S.secs[0],layout:computeLayout(0)},{w:60,x:0})`,c);
 assert.equal(ok,false);assert.equal(JSON.stringify(c.S.secs),before);
});
function cameraFixture(){
 const calls={reopen:0};
 const c=vm.createContext({snapItemEdge(){return null},calls,focusReady:false,scale:1,cameraX:0,vs:0,vz:1,hist:[],redoH:[],G:{},frontPoint(e){return{x:e.clientX/c.scale+c.cameraX,y:-e.clientY/c.scale}},$(selector){return{classList:{contains(){return true}}}},itemResizeFocusReady(){return c.focusReady},hidePop(){},reopenItemPanel(){calls.reopen++},update(){},applyItemEdgeSize(a,q){c.target=q},sceneSnapshot(){return c.target?'changed':'original'},restoreScene(){calls.restored=true}});
 c.itemEdgeGesture={pointer:1,edge:'right',g:{x0:0,x1:50,bayL:0,bw:200,w:50,h:30,y0:0,y1:30},pressX:100,pressY:100,lastX:100,lastY:100,delta:0,moved:false,layout:[],index:0,minW:25,minH:15,maxH:50,section:0,original:[],handle:{classList:{add(){},remove(){}},hasPointerCapture(){return false}}};
 Object.assign(c,{itemEdgeSize:context.itemEdgeSize});
 gestureFixture(c);c.itemEdgeGesture.edit=c.history.begin();
 return {c,calls,run:code=>vm.runInContext(code,c)};
}
test('resizing responds immediately without hiding the panel',()=>{
 const {c,calls,run}=cameraFixture();
 run('moveItemEdgeResize({pointerId:1,clientX:130,clientY:100})');assert.equal(c.target.w,80);
 c.cameraX=100;c.scale=2;
 run('moveItemEdgeResize({pointerId:1,clientX:130,clientY:100})');assert.equal(c.target.w,80);
 run('moveItemEdgeResize({pointerId:1,clientX:140,clientY:100})');assert.equal(c.target.w,85);
 run('finishItemEdgeResize()');assert.equal(calls.reopen,0);assert.equal(c.hist.length,1);
});
test('a click without dragging leaves size and undo history unchanged',()=>{
 const {c,calls,run}=cameraFixture();
 run('moveItemEdgeResize({pointerId:1,clientX:102,clientY:100});finishItemEdgeResize()');
 assert.equal(c.target,undefined);assert.equal(c.hist.length,0);
});
test('cancelled resizing restores the item',()=>{
 const {c,calls,run}=cameraFixture();
 run('moveItemEdgeResize({pointerId:1,clientX:130,clientY:100});finishItemEdgeResize(true)');
 assert.equal(calls.restored,true);assert.equal(c.hist.length,0);
});

 test('edge resizing lets go of a flight and never turns or moves the view, on mobile and desktop',()=>{
 const {createItemResize}=require('../src/editor/presentation/item-resize.js');
 for(const width of [390,1200]){
  const calls=[];
  const item={k:'drawer',h:22};
  const chosen={...nothingChosen(),item:0},state={doors:'none',secs:[[item]]};
  const handle={classList:{add(){},remove(){}},setPointerCapture(){},hasPointerCapture(){return false}};
  const api=createItemResize({studioCtx: PLATFORM_STUDIO, dom:{width},geometry:{itemGeom:()=>({...g,freeTop:50}),resizeObstacles:()=>[],itemMinW:()=>25,effectiveMin:()=>15,effectiveMax:()=>30,widths:()=>[200],ih:()=>190,interiorFloor:()=>9.8},model:{activeCabinet:()=>({state,chosen}),scene:{activeWardrobe:1},snapshot:()=> 'original'},picking:{frontBlocks:()=>false,frontPoint:()=>({x:0,y:0})},camera:new Proxy({},{get:(_,name)=>()=>{calls.push(name)}}),cameraState:{tgt:{y:100},vs:0,vz:1},interactionState:{},commands:{},history:{begin:()=>({keep:()=>false,cancel(){}})},changes:{together:deed=>deed()},shellState:{},inspector:{},renderState:{},callbacks:{cancelMovement(){}}});
  api.beginItemEdgeResize({button:0,pointerId:1,clientX:100,clientY:100,preventDefault(){},stopPropagation(){}},'right',handle);
  assert.deepEqual(calls,['camRelease']);
  api.finishItemEdgeResize();
  assert.deepEqual([...new Set(calls)],['camRelease']);
 }
});

test('edge resize catches within its screen tolerance, holds through the release and lets go beyond it',()=>{
 const {c,api,begin,interactionState}=edgeGestureFixture([
  {k:'drawer',h:20,w:34,x:15,y:25},{k:'sdrawer',h:20,w:10,x:50,y:25}],0);
 begin('right');const a=interactionState.itemEdgeGesture;
 a.tolerance=.5;a.lock=null;
 const gapAt=gap=>{a.delta=(10-gap)/10;const align=api.snapItemEdge(a);
  const target=align?.target??c.itemEdgeSize(a.g,a.edge,a.delta,a.layout,a.index,a.minW,a.minH,a.maxH);
  return {align,left:Math.round((50-target.x-target.w)*10)};};
 for(const gap of [10,8,6]){const r=gapAt(gap);assert.equal(r.align,null,gap+' mm away stays free');assert.equal(r.left,gap);}
 for(const gap of [5,3,1,0]){const r=gapAt(gap);assert.ok(r.align,gap+' mm away is caught');assert.equal(r.left,0,'caught edges touch');}
 // A finger or mouse settling while it lets go stays caught (hold), as the guide showed.
 {const r=gapAt(7);assert.ok(r.align,'held within the hold distance');assert.equal(r.left,0);}
 {const r=gapAt(10);assert.equal(r.align,null,'beyond the hold it lets go');assert.equal(r.left,10);}
 api.finishItemEdgeResize(true);
});

test('top and bottom edges line up with boards in the bay beside them',()=>{
 for(const [edge,boardY,travel] of [['top',67,2.6],['bottom',38,-2.8]]){
  const {c,api,begin,move,interactionState}=edgeGestureFixture([],0,{w:203.6,n:2,wt:[1,1],
   secs:[[{k:'shelf',h:25,y:40}],[]],dividers:[{i:1,orientation:'horizontal',x0:0,x1:100,y:boardY}]});
  const board=c.resizeObstacles(1).at(-1),face=edge==='top'?board.y1:board.y0;
  begin(edge);move(travel);
  const g=c.itemGeom(0,0),guide=interactionState.itemEdgeGesture.guide;
  assert.ok(guide,edge+': the board in the next bay offers a line');
  assert.ok(Math.abs((edge==='top'?g.y1:g.y0)-face)<1e-9,edge+' edge lands on the board face');
  api.finishItemEdgeResize();
 }
});
