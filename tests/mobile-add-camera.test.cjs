const { PLATFORM_KNOWN } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createInspectorPresenter}=require('../src/presentation/editor/inspector-presenter.js');
const {furnitureOffer}=require('../src/domain/furniture/furniture-offer.ts');
const {createCameraController}=require('../src/presentation/viewport/camera-controller.js');
const {createCameraState}=require('../src/presentation/viewport/camera-state.ts');
const {createEditorState}=require('../src/application/projects/editor-state.ts');
const {createDesignCommands}=require('../src/application/commands/design-commands.ts');
const {createWardrobeGeometry}=require('../src/domain/geometry/wardrobe-geometry.js');
const {createCabinetGeometry}=require('../src/domain/geometry/cabinet-geometry.js');
const { catalogPort } = require('../src/domain/catalog/catalog-port.ts');
const { platformCatalog } = require('../src/domain/catalog/platform-catalog.ts');
const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const platform = catalogPort(platformCatalog());
const platformPort = catalogPort(platformCatalog());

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
 const state=createEditorState(platform),wardrobes=[{id:1,x:0,y:0,z:0,angle:0,state}];
 const model={scene:{wardrobes,activeWardrobe:1},activeCabinet:()=>wardrobes[0]};
 const geometry=createWardrobeGeometry(PLATFORM_KNOWN, ()=>state),cameraState=createCameraState({reducedMotion:{matches:true}});
 const camera=createCameraController({studioCtx: PLATFORM_STUDIO, dom,model,geometry,cameraState,inspector:{},resources:{},renderState:{},interactionState:{},
  cabinetGeometry:createCabinetGeometry(PLATFORM_KNOWN, ()=>wardrobes),viewport:{resize(){}},clock:{now:()=>0}});
 const inspector=createInspectorPresenter({ studioCtx: platformPort, offer: furnitureOffer(platformPort), dom,model,geometry,cameraState,camera,studioPanel:{},elements:{},commands:{}});
 cameraState.dist=700;camera.resize();
 return {state,camera,cameraState,inspector,model,close(){inspector.hidePop();height=900;camera.resize();camera.cameraTick(2000,1/60);}};
}

for(const kind of ['drawer','short','shelf'])test(`mobile: adding ${kind} and closing the catalogue retains the camera pose`,()=>{
 const f=fixture(),commands=createDesignCommands(PLATFORM_KNOWN, ()=>f.state, {}, { fittings: undefined, items: platform, limits: platform.limits }),before=f.camera.camNow();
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
