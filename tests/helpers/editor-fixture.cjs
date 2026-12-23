// Fixtures execute imported production modules. VM scripts below only describe inputs.
const { PLATFORM_STUDIO } = require('./platform-catalog.cjs');
const {createWardrobeGeometry}=require('../../src/furniture/domain/geometry/wardrobe-geometry.js');
const {createDesignCommands}=require('../../src/planner/application/commands/design-commands.js');
const {createEditorGestures}=require('../../src/editor/presentation/editor-gestures.js');
const { studioContext } = require('../../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../../src/setup/domain/platform-catalog.ts');
const { openEdit } = require('../../src/editing/application/history/open-edit.ts');
const { chooseInside, nothingChosen } = require('../../src/editing/application/projects/editor-scene.ts');
const platform = studioContext(platformCatalog());
/** The piece of the fixture: its design (`c.S`) and what is chosen in it (`c.chosen`). */
function pieceOf(c){c.chosen={...nothingChosen(),...c.chosen};return {get state(){return c.S},get chosen(){return c.chosen},set chosen(now){c.chosen=now}};}
function designFixture(c){
 const piece=pieceOf(c);
 Object.assign(c,createWardrobeGeometry(PLATFORM_STUDIO, ()=>c.S),createDesignCommands(PLATFORM_STUDIO,()=>piece, {changed:()=>c.update?.(),report:()=>{},workInside:()=>{c.deep=true;}}, { fittings: undefined, items: platform, limits: platform.limits }));
 return c;
}
/** Whether the fixture still works in the bay its chosen door closes. */
const onLeaf=({leaf,focusOn,deep,activeWardrobe},{bay,item,divider})=>focusOn&&deep&&leaf.wardrobe===activeWardrobe&&leaf.bay===bay&&item<0&&divider<0;
/** Selects in the fixture `c`, whose own fields are the selection. */
function selecting(c,piece){
 c.change=({inside,piece:id,...next}={})=>{if(id!==undefined)c.activeWardrobe=id;if(inside)chooseInside(piece,inside);Object.assign(c,next);if(c.leaf&&!onLeaf(c,piece.chosen))c.leaf=null;c.update?.();};
 c.toFurniture=next=>c.change({...next,focusOn:true});
 return c;
}
function dependencies(c){const piece=pieceOf(c);return {
 studioCtx:PLATFORM_STUDIO,
 dom:require('./dom-fixture.cjs').domFixture(),
 camera:c, rendering:c, interactions:c, inspector:c, planner:c, shell:c, picking:c,
 cameraState:c, interactionState:c, renderState:c, selectionState:selecting(c,piece), changes:{tell:()=>c.update?.(),together:deed=>deed()}, plannerState:c, shellState:c,
 geometry:c, cabinetGeometry:c, resources:c, commands:c, sceneCommands:c,
 history:c.history, redraws:{tell:()=>c.build?.(),listen:()=>()=>{}}, lifetime:c.lifetime, settings:{budget:900}, touch:{pinch(){},release(){},followEdge(){},stopFollowing(){}},
 model:{get scene(){return {wardrobes:c.wardrobes,activeWardrobe:c.activeWardrobe}},activeCabinet:()=>({...c.activeCabinet?.(),state:c.S,chosen:c.chosen}),snapshot:()=>c.sceneSnapshot(),restore:s=>c.restoreScene(s)}
};}
function gestureFixture(c){
 c.history={begin:()=>openEdit({model:{snapshot:()=>c.sceneSnapshot(),restore:s=>c.restoreScene(s)},changedFrom:was=>was!==c.sceneSnapshot(),checkpoint:was=>c.hist.push(was),tell:()=>c.update?.()})};
 c.histUI??=()=>{};
 const overrides={...c};
 Object.assign(c,createEditorGestures(dependencies(c)),overrides);
 return c;
}
module.exports={designFixture,gestureFixture,dependencies};
