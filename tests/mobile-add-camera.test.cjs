const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createInspectorPresenter}=require('../src/editor/presentation/inspector-presenter.js');
const {furnitureOffer}=require('../src/furniture/domain/furniture-offer.ts');
const {createCameraController}=require('../src/view-3d/presentation/camera-controller.js');
const {createChanges}=require('../src/editing/application/changes.ts');
const {createCameraState}=require('../src/view-3d/presentation/camera-state.ts');
const {createEditorState}=require('../src/furniture/application/projects/editor-state.ts');
const {createDesignCommands}=require('../src/planner/application/commands/design-commands.ts');
const {createWardrobeGeometry}=require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const {createCabinetGeometry}=require('../src/layout/domain/geometry/cabinet-geometry.js');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');
const platform = studioContext(platformCatalog());
const platformPort = studioContext(platformCatalog());

function fixture(width=375,context) {
 let height=690;
 const nodes=new Map();
 const $=id=>{
  if(!nodes.has(id)){
   const classes=new Set();
   nodes.set(id,{dataset:{},classList:{contains:k=>classes.has(k),add:(...ks)=>ks.forEach(k=>classes.add(k)),remove:(...ks)=>ks.forEach(k=>classes.delete(k))},
    getBoundingClientRect:()=>({width,height})});
  }
  return nodes.get(id);
 };
 const document={documentElement:{hasAttribute:()=>false},querySelector:s=>s==='#pop2.show'&&$('#pop2').classList.contains('show')?$('#pop2'):null,
  querySelectorAll:()=>['#pop2','#pop3','#pop4'].map($).filter(p=>p.classList.contains('show'))};
 const dom={width,$,document};
 $('#pop2').classList.add('show');if(context)$('#pop2').dataset.addContext=context;
 const state=createEditorState(platform),wardrobes=[{id:1,x:0,y:0,z:0,angle:0,state,chosen:nothingChosen()}];
 const model={scene:{wardrobes,activeWardrobe:1},activeCabinet:()=>wardrobes[0]};
 const geometry=createWardrobeGeometry(PLATFORM_STUDIO, ()=>state),cameraState=createCameraState({reducedMotion:{matches:true}});
 const camera=createCameraController({studioCtx: PLATFORM_STUDIO, dom,model,geometry,cameraState,inspector:{},resources:{},renderState:{},interactionState:{},
  cabinetGeometry:createCabinetGeometry(PLATFORM_STUDIO, ()=>wardrobes),viewport:{resize(){}},clock:{now:()=>0}});
 const inspector=createInspectorPresenter({ studioCtx: platformPort, offer: furnitureOffer(platformPort), dom,model,geometry,cameraState,camera,studioPanel:{},elements:{},commands:{},changes:createChanges()});
 cameraState.dist=700;camera.resize();
 return {state,camera,cameraState,inspector,model,close(){inspector.hidePop();height=900;camera.resize();camera.cameraTick(2000,1/60);}};
}

for(const kind of ['drawer','short','shelf'])test(`mobile: adding ${kind} and closing the catalogue retains the camera pose`,()=>{
 const f=fixture(),commands=createDesignCommands(PLATFORM_STUDIO, ()=>f.model.activeCabinet(), {}, { fittings: undefined, items: platform, limits: platform.limits }),before=f.camera.camNow();
 commands.addMod(kind);
 assert.ok(f.state.secs.flat().length||f.state.dividers.length,'The fitting was placed');
 f.close();
 // The view grows from 690 to 900 px tall: the camera backs away by as much, so the wardrobe keeps its size on screen.
 assert.deepEqual(f.camera.camNow(),{...before,dist:before.dist*900/690},'Canvas growth must not refit the wardrobe or zoom in or out');
 assert.equal(f.cameraState.camGoal,null);
});
for(const [width,context] of [[375,'wardrobe'],[375,'room'],[1440,'wardrobe'],[1440,undefined]])test(`${width}px ${context??'fittings'}: closing the catalogue leaves the view where it was`,()=>{
 const f=fixture(width,context),before=f.camera.camNow(),shift=f.cameraState.vs;f.close();
 assert.deepEqual(f.camera.camNow(),{...before,dist:before.dist*900/690});assert.equal(f.cameraState.vsT,shift);
});
