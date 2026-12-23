const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createEditorModel}=require('../src/ideas/application/projects/session-start.ts');
const {createEditorState}=require('../src/furniture/application/projects/editor-state.ts');
const {createSceneCommands}=require('../src/layout/application/commands/scene-commands.ts');
const {createWardrobeSizeBackend}=require('../src/layout/presentation/wardrobe-size-backend.ts');
const {createShapeSession}=require('../src/room/presentation/surface-shape-session.ts');
const {applyShapeField}=require('../src/room/presentation/surface-shape-fields.ts');
const {addPoint,stepEdge}=require('../src/basics/domain/geometry/profile-polygon.ts');
const {wardrobeDrawingRoof}=require('../src/layout/domain/size-drawing-profile.ts');
const { editsOf } = require('./helpers/edits.ts');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');
const platform = studioContext(platformCatalog());
const platformPort = studioContext(platformCatalog());
function fixture(){
 const model=createEditorModel(platform, {wardrobes:[{id:1,name:'Wardrobe',x:0,y:0,z:0,angle:0,state:createEditorState(platform), chosen: nothingChosen()}],activeWardrobe:1,nextWardrobeId:2});
 const messages=[],{history,changes,redraws,steps:checkpoints}=editsOf(model);
 const commands=createSceneCommands(()=>model.scene,{ studioCtx: platformPort, checkpoint:()=>history.checkpoint(model.snapshot()),report:m=>messages.push(m)});
 const backend=createWardrobeSizeBackend({studioCtx:PLATFORM_STUDIO,model,sceneCommands:commands,history,redraws,report:m=>messages.push(m)});
 const session=createShapeSession({model,sceneCommands:commands,history,redraws,changes,callbacks:{},backend});
 const ref={kind:'wall',id:'wardrobe:1'};
 return{model,commands,backend,session,ref,checkpoints,messages,state:()=>model.activeCabinet().state,read:view=>backend.read(ref,view)};
}
test('wardrobes expose front/side drawings and compact dimension fields through the shared backend',()=>{
 const f=fixture();
 assert.equal(f.read().points.length,4);
 assert.deepEqual(f.backend.fields(f.read(),f.read().points,null).map(x=>x.label),['Width','Height','Depth']);
 const side=f.read('side');assert.equal(side.points[1].x,f.state().d);
 assert.deepEqual(f.backend.fields(side,side.points,null).map(x=>x.label),['Depth','Height']);
 // How far from the floor is a size only of a piece that is off it.
 f.state().stands='wall';
 assert.deepEqual(f.backend.fields(f.read(),f.read().points,null).map(x=>x.label),['Width','Height','Depth','From the floor']);
});
test('typed drawing width, height, depth and floor position apply through validated commands with one undo each',()=>{
 const f=fixture();
 for(const [key,value] of [['width',220],['height',210],['floor',15]]){
  const s=f.read(),next=applyShapeField(s,s.points,null,key,value),before=f.model.snapshot();
  assert.ok(next);assert.equal(f.backend.write(f.ref,next,'front'),true,key);
  assert.equal(f.checkpoints.at(-1),before);
  if(key==='width')assert.equal(f.state().w,value);
  if(key==='height')assert.equal(f.state().h,value);
  if(key==='floor')assert.equal(f.model.activeCabinet().y,value);
 }
 const s=f.read();assert.equal(f.backend.field('depth',70,s,null),true);assert.equal(f.state().d,70);
 const beforeSide=f.model.snapshot();assert.equal(f.backend.field('width',65,f.read('side'),null),true);
 assert.equal(f.state().d,65);assert.equal(f.state().w,220);
 assert.equal(f.checkpoints.length,5);assert.equal(f.checkpoints.at(-1),beforeSide);
});
test('a typed size the piece is not made in is refused with its own reason, and nothing is said of a change that was not kept',()=>{
 const f=fixture(),before=f.model.snapshot();
 for(const depth of [5,500]){
  f.messages.length=0;
  assert.equal(f.backend.field('depth',depth,f.read(),null),false);
  assert.deepEqual(f.messages,['Keep the depth within the wardrobe size limits.']);
 }
 // The width's reason is the panel's own, beside the field (resize-recovery.ts).
 const blocked=[],backend=createWardrobeSizeBackend({studioCtx:PLATFORM_STUDIO,model:f.model,sceneCommands:f.commands,history:{begin:()=>({keep(){assert.fail('nothing to undo');}})},redraws:{tell(){}},report:m=>f.messages.push(m),blocked:w=>blocked.push(w)});
 f.messages.length=0;
 for(const width of [1,5000])assert.equal(backend.field('width',width,f.read(),null),false);
 assert.deepEqual([blocked,f.messages],[[1,5000],[]]);
 assert.equal(f.model.snapshot(),before);
});
test('front edge points and steps are editable and side slopes preserve front/rear geometry',()=>{
 const f=fixture(),s=f.read(),point=addPoint(s.points,2);assert.ok(point);
 assert.equal(f.backend.write(f.ref,point.points,'front'),true);
 assert.equal(f.state().shape.top.length,3);
 const current=f.read(),step=stepEdge(current.points,2,current.bounds);assert.ok(step);
 assert.equal(f.backend.write(f.ref,step.points,'front'),true);
 assert.ok(f.state().shape.top.length>3);
 const side=f.read('side'),sloped=side.points.map((p,i)=>i===3?{...p,y:p.y-20}:p);
 assert.equal(f.backend.write(f.ref,sloped,'side'),true);
 assert.ok(f.state().shape.back.some((y,i)=>y!==f.state().shape.top[i].y));
});
test('drawing previews do not accumulate changes, reject invalid geometry atomically and commit one undo step',()=>{
 const f=fixture(),before=f.model.snapshot(),s=f.read();assert.equal(f.session.begin(f.ref,'front'),true);
 for(const width of [220,240,210])assert.equal(f.session.preview(applyShapeField(s,s.points,null,'width',width)),true);
 assert.equal(f.state().w,210);assert.equal(f.checkpoints.length,0);
 const valid=f.model.snapshot();assert.equal(f.session.preview(s.points.map((p,i)=>i===0?{...p,y:10}:p)),false);
 assert.equal(f.model.snapshot(),valid);
 f.session.end();assert.equal(f.state().w,210);assert.deepEqual(f.checkpoints,[before]);
 f.model.restore(f.checkpoints[0]);assert.equal(f.model.snapshot(),before);
});
test('cancelling drawing edits restores size, shape, furniture position and fittings',()=>{
 const f=fixture(),before=f.model.snapshot(),s=f.read();f.session.begin(f.ref,'front');
 f.session.preview(applyShapeField(s,s.points,null,'width',220));f.session.cancel();
 assert.equal(f.model.snapshot(),before);assert.equal(f.checkpoints.length,0);
});
test('invalid bases and excessive dimensions cannot silently deform or clamp a wardrobe',()=>{
 const f=fixture(),s=f.read(),before=f.model.snapshot();
 assert.equal(wardrobeDrawingRoof(s.points.map((p,i)=>i===0?{...p,y:10}:p)),null);
 assert.equal(f.backend.write(f.ref,applyShapeField(s,s.points,null,'width',700),'front'),false);
 assert.equal(f.backend.field('depth',200,s,null),false);
 assert.equal(f.model.snapshot(),before);assert.equal(f.checkpoints.length,0);
});

test('an outer corner resizes its connected upright side instead of producing a false collision',()=>{
 const f=fixture(),s=f.read(),before=f.model.snapshot();
 const requested=s.points.map((p,i)=>i===3?{x:p.x+5,y:p.y-20}:p);
 const projected=f.backend.project(s,requested),roof=wardrobeDrawingRoof(projected);
 assert.ok(roof);assert.equal(roof.width,195);assert.equal(projected[0].x,projected[3].x);
 assert.equal(f.backend.write(f.ref,projected,'front'),true);
 assert.equal(f.backend.problem(),null);assert.equal(f.state().w,195);
 assert.equal(f.state().shape.top[0].y,210);assert.deepEqual(f.checkpoints,[before]);
});
test('corner shrinking beside a touching wardrobe succeeds; expansion into it reports the actual collision',()=>{
 const f=fixture();f.model.scene.wardrobes.push({id:2,name:'Neighbour',x:200,y:0,z:0,angle:0,state:structuredClone(f.state()), chosen: nothingChosen()});
 const s=f.read(),before=f.model.snapshot();
 const expanded=applyShapeField(s,s.points,null,'width',220);
 assert.equal(f.backend.write(f.ref,expanded,'front',false,true),false);
 assert.match(f.backend.problem(),/run into the wardrobe/i);assert.equal(f.model.snapshot(),before);
 const corner=s.points.map((p,i)=>i===3?{x:p.x+5,y:p.y-20}:p);
 assert.equal(f.backend.write(f.ref,f.backend.project(s,corner),'front'),true);
 assert.equal(f.backend.problem(),null);assert.equal(f.state().w,195);
});
test('a base corner keeps the whole base level and can be undone as one edit',()=>{
 const f=fixture(),s=f.read(),before=f.model.snapshot();
 const moved=s.points.map((p,i)=>i===0?{...p,y:10}:p),projected=f.backend.project(s,moved);
 assert.equal(projected[0].y,10);assert.equal(projected[1].y,10);
 assert.equal(f.backend.write(f.ref,projected,'front'),true);assert.equal(f.model.activeCabinet().y,10);
 assert.deepEqual(f.checkpoints,[before]);f.model.restore(f.checkpoints[0]);assert.equal(f.model.snapshot(),before);
});
