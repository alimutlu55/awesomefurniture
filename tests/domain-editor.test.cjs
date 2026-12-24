const { PLATFORM_STUDIO, esm: platformLoaded } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');
const platform = studioContext(platformCatalog());
const state=()=>({w:200,h:230,d:60,n:2,wt:[100,100,100,100,100,100],secs:[[{k:'drawer',h:22}],[{k:'drawer',h:22}]],dividers:[],profile:{longDrop:160,reach:185,allowLift:false,needs:{short:24,long:6,pants:12,folded:30,shoes:8,small:30}},fin:'Oak',doors:'none'});
test('domain geometry checks movement without browser or changing the design',async()=>{
 await platformLoaded;
 const {createWardrobeGeometry}=await import('../src/furniture/domain/geometry/wardrobe-geometry.js');
 const design=state(),before=structuredClone(design),rules=createWardrobeGeometry(PLATFORM_STUDIO, ()=>design);
 const plan=rules.planItemMove({i:0,j:0},1,1);
 assert.equal(plan.valid,true);assert.deepEqual(design,before);
 design.dividers=[{i:1,orientation:'vertical',x:30,y0:0,y1:218.4}];
 assert.equal(rules.planItemMove({i:0,j:0},1,1).valid,false);
});
test('cabinet collision rules use explicit scene inputs and stop tunnelling',async()=>{
 await platformLoaded;
 const {createCabinetGeometry}=await import('../src/layout/domain/geometry/cabinet-geometry.js');
 const cabinets=[{id:1,x:0,y:0,z:0,angle:0,state:state(),chosen:nothingChosen()},{id:2,x:250,y:0,z:0,angle:0,state:state(),chosen:nothingChosen()}];
 const geometry=createCabinetGeometry(PLATFORM_STUDIO, ()=>cabinets),pose=geometry.safeCabinetTranslation(cabinets[0],{x:1000,y:0,z:0});
 assert.ok(pose.x<=50);assert.ok(pose.x>49.9);assert.equal(cabinets[0].x,0);
});
test('application resize command rejects overlaps without touching the design',async()=>{
 await platformLoaded;
 const {createDesignCommands}=await import('../src/planner/application/commands/design-commands.js');
 const design=state(),piece={state:design,chosen:nothingChosen()};design.n=1;design.w=103.6;design.secs=[[{k:'drawer',h:22,w:50,x:0,y:0},{k:'drawer',h:22,w:50,x:50,y:0}]];
 const commands=createDesignCommands(PLATFORM_STUDIO, ()=>piece, {}, { fittings: undefined, items: platform, limits: platform.limits }),before=structuredClone(design);
 const geometry=(await import('../src/furniture/domain/geometry/wardrobe-geometry.js')).createWardrobeGeometry(PLATFORM_STUDIO, ()=>design);
 const g=geometry.itemGeom(0,0);
 assert.equal(commands.applyItemEdgeSize({g,edge:'right',index:0,section:0,layout:geometry.computeLayout(0),original:design.secs[0]},{w:60,x:0}),false);
 assert.deepEqual(design,before);
});
test('application commands add shelves and fittings in free spaces without a DOM',async()=>{
 await platformLoaded;
 const {createDesignCommands}=await import('../src/planner/application/commands/design-commands.js');
 const design=state(),piece={state:design,chosen:nothingChosen()};design.n=1;design.secs=[[],[],[],[],[],[]];
 const events=[],commands=createDesignCommands(PLATFORM_STUDIO, ()=>piece, {report:m=>events.push(m)}, { fittings: undefined, items: platform, limits: platform.limits });
 commands.addSpaceDivider();assert.equal(design.dividers.length,1);
 commands.addShelfBoard();assert.equal(design.dividers.length,2);
 assert.equal(design.dividers[1].orientation,'horizontal');
 commands.addMod('drawer');assert.equal(design.secs[0].length,1);
 assert.equal(design.secs[0][0].k,'drawer');assert.equal(piece.chosen.item,-1);
 assert.ok(!events.includes('Drawer added'));
});
test('application commands clamp reachable height and keep accessibility rules',async()=>{
 await platformLoaded;
 const {createDesignCommands}=await import('../src/planner/application/commands/design-commands.js');
 const design=state(),piece={state:design,chosen:nothingChosen()},commands=createDesignCommands(PLATFORM_STUDIO, ()=>piece, {}, { fittings: undefined, items: platform, limits: platform.limits });
 assert.equal(commands.setWardrobeReach(999),true);assert.equal(design.profile.reach,210);
 design.profile.accessible=true;
 assert.equal(commands.setWardrobeReach(150),false);assert.equal(design.profile.reach,210);
});
test('scene history commits a whole gesture once, bounds undo and clears redo on edits',async()=>{
 await platformLoaded;
 const {createSceneHistory}=await import('../src/editing/application/history/scene-history.js');
 let scene='a';const history=createSceneHistory(()=>scene,s=>scene=s,2);
 history.checkpoint();scene='b';history.checkpoint();scene='c';history.checkpoint();scene='d';
 assert.equal(history.undoCount,2);assert.equal(history.undo(),true);assert.equal(scene,'c');
 assert.equal(history.undo(),true);assert.equal(scene,'b');assert.equal(history.undo(),false);
 assert.equal(history.redo(),true);assert.equal(scene,'c');
 history.checkpoint();scene='e';assert.equal(history.redoCount,0);
});
test('scene commands duplicate independent cabinets and reject collision on resize',async()=>{
 await platformLoaded;
 const {createSceneCommands}=await import('../src/layout/application/commands/scene-commands.js');
 const initial=state();
 const scene={wardrobes:[{id:1,name:'Bedroom',x:0,y:0,z:0,angle:90,state:initial,chosen:nothingChosen()}],activeWardrobe:1,nextWardrobeId:2};
 const commands=createSceneCommands(()=>scene,{ studioCtx: platform, initialDesign:()=>structuredClone(initial)});
 const copy=commands.addCabinet(true);assert.equal(copy.angle,90);copy.state.secs[0][0].h=30;
 assert.equal(initial.secs[0][0].h,22);assert.equal(scene.activeWardrobe,2);
 // Beside a wardrobe turned a quarter is along z: stand both in line along x.
 assert.ok(Math.abs(copy.x)<1e-6 && Math.abs(copy.z)>=200);
 copy.angle=0;copy.x=200;copy.z=0;scene.wardrobes[0].angle=0;
 assert.equal(commands.setCabinetSize('w',300),false);assert.equal(copy.state.w,200);
 assert.equal(commands.removeCabinet(),copy.name);assert.equal(scene.wardrobes.length,1);
 assert.equal(commands.removeCabinet(),'Bedroom');assert.equal(scene.wardrobes.length,0);
 assert.equal(commands.removeCabinet(),false);
});
test('item property commands refuse overlap and restore every layout property',async()=>{
 await platformLoaded;
 const {createDesignCommands}=await import('../src/planner/application/commands/design-commands.js');
 const design=state(),piece={state:design,chosen:nothingChosen()};design.n=1;design.w=103.6;design.secs=[[{k:'drawer',h:22,w:50,x:0,y:0},{k:'drawer',h:22,w:50,x:50,y:0}]];
 const commands=createDesignCommands(PLATFORM_STUDIO, ()=>piece, {}, { fittings: undefined, items: platform, limits: platform.limits }),before=structuredClone(design.secs);
 assert.equal(commands.editItem(0,0,{fullWidth:true}),false);assert.deepEqual(design.secs,before);
 assert.equal(commands.editItem(0,0,{finish:'Walnut'}),true);assert.equal(design.secs[0][0].f,'Walnut');
});
test('live cabinet size previews enforce collisions without recording history',async()=>{
 await platformLoaded;
 const {createSceneCommands}=await import('../src/layout/application/commands/scene-commands.js');
 const scene={wardrobes:[{id:1,x:0,y:0,z:0,angle:0,state:state(),chosen:nothingChosen()},{id:2,x:230,y:0,z:0,angle:0,state:state(),chosen:nothingChosen()}],activeWardrobe:1,nextWardrobeId:3};
 let checkpoints=0;const commands=createSceneCommands(()=>scene,{ studioCtx: platform, checkpoint:()=>checkpoints++});
 assert.equal(commands.setCabinetSize('h',240,false),true);assert.equal(scene.wardrobes[0].state.h,240);
 assert.equal(commands.setCabinetSize('w',300,false),false);assert.equal(scene.wardrobes[0].state.w,200);
 assert.equal(checkpoints,0);
 assert.equal(commands.setCabinetSize('h',250),true);assert.equal(checkpoints,1);
 assert.equal(commands.setCabinetSize('h',250),false);assert.equal(checkpoints,1);
});
test('camera module can animate a view using presentation ports without mounting the editor',async()=>{
 await platformLoaded;
 const THREE=await import('three');
 const {createCameraController}=await import('../src/view-3d/presentation/camera-controller.js');
 const view={az:0,el:.1,dist:500,tgt:new THREE.Vector3(0,100,0),tgtY:100,vs:0,vz:1,vzT:1,camGoal:null,zoomTarget:null,zoomAnchor:null,zoomFocus:null,reducedCameraMotion:{matches:true},activeCabinet:()=>({x:0,y:0,z:0,angle:0}),S:{w:200,h:200,d:60},focusOn:false,inside:()=>false};
 Object.assign(view,createCameraController(require('./helpers/editor-fixture.cjs').dependencies(view)));
 view.cameraZoom(.5);assert.equal(view.dist,250);assert.equal(view.zoomTarget,null);
});
test('viewport lifetime cancels frames, timers, listeners and observers exactly once',async()=>{
 await platformLoaded;
 const {createEditorLifetime}=await import('../src/kit/presentation/viewport/editor-lifetime.js');
 const frames=new Map(),timers=new Map(),cancelled=[],events=[];let next=0;
 const lifetime=createEditorLifetime({requestFrame:fn=>{frames.set(++next,fn);return next},cancelFrame:id=>cancelled.push(id),setTimer:fn=>{timers.set(++next,fn);return next},clearTimer:id=>cancelled.push(id)});
 const target={addEventListener:(...a)=>events.push(['add',...a]),removeEventListener:(...a)=>events.push(['remove',...a])};
 let work=0,disconnected=0;const handler=()=>work++;
 lifetime.listen(target,'change',handler);lifetime.observe({observe(){},disconnect(){disconnected++}},target,{});
 lifetime.frame(handler);lifetime.timeout(handler,5);lifetime.dispose();lifetime.dispose();
 frames.get(1)();timers.get(2)();assert.equal(work,0);assert.equal(disconnected,1);assert.deepEqual(cancelled,[1,2]);
 assert.equal(events[1][0],'remove');assert.equal(events[1][2],handler);
});
test('opening the planner schedules uncached ideas through its application service',async()=>{
 await platformLoaded;
 const {createPlannerPresenter}=await import('../src/editor/presentation/planner-presenter.js');
 const originalDocument=global.document;let scheduled=0,focused=0;
 const classes=new Set();
 const sheet={dataset:{}};
 const elements={'#wizard':{hidden:true,querySelector:()=>sheet},'#app':{dataset:{},getRootNode:()=>({querySelectorAll:()=>[]}),inert:false,classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}},'#ideas-count':{},'#preferences-note':{},'#ideas':require('./helpers/loading-surface.cjs').loadingSurface(),'#close-wizard':{focus(){focused++}},'#launch-wizard':{focus(){}}};
 global.document={activeElement:null,querySelector:key=>elements[key]??(elements[key]={hidden:true,classList:{remove(){}},setAttribute(){},getRootNode:()=>({querySelectorAll:()=>[]})}),querySelectorAll:()=>[]};
 try{
  const ports={closeDD(){},hidePop(){},syncPreferences(){},$:key=>elements[key],plannerConfig:()=>({}),plannerService:{has:()=>false},lifetime:{cancelFrame(){},cancelTimeout(){},frame(){scheduled++;return 1}},openRaf:0,openTimer:null,ideasTimer:null};
  const presenter=createPlannerPresenter({studioCtx: PLATFORM_STUDIO, planInBackground: () => null, dom:require('./helpers/dom-fixture.cjs').domFixture(), shell:ports,inspector:ports,geometry:ports,plannerState:ports,plannerService:ports.plannerService,lifetime:ports.lifetime,model:{activeCabinet:()=>({state:{profile:{needs:{},growth:15}}})}});presenter.openWizard();assert.equal(classes.has('auto-design-open'),true);assert.equal(sheet.dataset.sheetPosition,'full');assert.equal(elements['#wizard'].hidden,false);assert.equal(elements['#app'].inert,true);assert.equal(scheduled,1);assert.equal(focused,1);presenter.closeWizard();assert.equal(classes.has('auto-design-open'),false);assert.equal(elements['#wizard'].hidden,true);assert.equal(elements['#app'].inert,false);
 }finally{global.document=originalDocument}
});
test('cabinet reset clears the interior and keeps sideboard dimensions, position and the reach-line toggle',async()=>{
 await platformLoaded;
 const {createSceneCommands}=await import('../src/layout/application/commands/scene-commands.js');
 const {createEditorModel}=await import('../src/ideas/application/projects/session-start.js');
 const model=createEditorModel(platform),cabinet=model.activeCabinet(),state=cabinet.state;
 Object.assign(cabinet,{name:'Sideboard',x:50,y:10,z:25,angle:90});
 Object.assign(state,{w:180,h:75,d:45,reachLine:true});
 state.secs[0]=[{k:'drawer',h:22}];
 const before=model.snapshot(),checkpoints=[];
 const commands=createSceneCommands(()=>model.scene,{ studioCtx: platform, checkpoint:()=>checkpoints.push(model.snapshot())});
 assert.equal(commands.resetCabinet(),true);
 assert.deepEqual([state.w,state.h,state.d],[180,75,45]);
 assert.deepEqual([cabinet.name,cabinet.x,cabinet.y,cabinet.z,cabinet.angle],['Sideboard',50,10,25,90]);
 assert.ok(state.secs.every(items=>items.length===0));
 assert.equal(state.reachLine,true);
 assert.deepEqual(checkpoints,[before]);
 model.restore(checkpoints[0]);assert.equal(model.snapshot(),before);
});
test('cabinet reset keeps an edited partition and the step it positions in the fitted top',async()=>{
 await platformLoaded;
 const {createSceneCommands}=await import('../src/layout/application/commands/scene-commands.js');
 const {createEditorModel}=await import('../src/ideas/application/projects/session-start.js');
 const {resolveShape}=await import('../src/furniture/domain/wardrobe/shape/wardrobe-shape.ts');
 const model=createEditorModel(platform),state=model.activeCabinet().state,commands=createSceneCommands(()=>model.scene, { studioCtx: platform });
 assert.equal(commands.applyShapeTemplate('stepped'),true);
 state.wt=[180,100,100,100,100,100];
 state.secs[0]=[{k:'shelf',h:30}];
 const before=resolveShape(PLATFORM_STUDIO, state);
 assert.equal(commands.resetCabinet(),true);
 assert.deepEqual(resolveShape(PLATFORM_STUDIO, state),before);
 assert.ok(state.secs.every(items=>items.length===0));
});
