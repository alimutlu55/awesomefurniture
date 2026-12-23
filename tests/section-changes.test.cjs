const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createEditorState}=require('../src/furniture/application/projects/editor-state.ts');
const {createDesignCommands}=require('../src/planner/application/commands/design-commands.ts');
const {scoreLayout}=require('../src/planner/domain/layout-score.ts');
const {createWardrobeGeometry}=require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { createSectionChangePlan }=require('../src/planner/application/commands/section-change-plan.ts');
const { bayAlone } = require('../src/editing/application/projects/editor-scene.ts');
const { planSectionChange } = createSectionChangePlan({ studioCtx: PLATFORM_STUDIO });
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
const need={short:0,long:0,pants:0,folded:12,shoes:0,small:0};
function setup(state,bay=0){const piece={state,chosen:bayAlone({bay})},history=[],reports=[];let changes=0;
 const commands=createDesignCommands(PLATFORM_STUDIO,()=>piece, {checkpoint:()=>history.push(structuredClone(state)),changed:()=>changes++,report:(message,action)=>reports.push({message,action}),requestUndo:()=>Object.assign(state,history.pop())}, { fittings: undefined, items: platform, limits: platform.limits });
 return {commands,history,reports,getChanges:()=>changes};
}
test('adding splits the selected designed section immediately and one Undo restores it',()=>{
 const state=createEditorState(platform);state.w=163.6;state.n=2;state.profile={...state.profile,needs:need,growth:0,upper:'none'};
 state.secs[0]=[{id:'left',k:'folded',purpose:'folded',h:22.8}];state.secs[1]=[{id:'right',k:'folded',purpose:'folded',h:22.8}];
 const before=structuredClone(state),{commands,history,reports,getChanges}=setup(state,1);
 commands.changeSections(1);
 assert.equal(state.n,3);assert.equal(history.length,1);assert.equal(getChanges(),1);
 assert.deepEqual(state.secs.flat().map(it=>it.id).sort(),['left','right']);
 assert.deepEqual(state.profile,before.profile,'Section changes do not engage Auto design or change its preferences');
 assert.equal(state.proposal,null);
 assert.ok(Math.abs(state.secs[0][0].w-79.1)<.01,'unselected bay keeps its width');
 assert.equal(reports.length,0,'a change that went through says nothing');
 Object.assign(state,history.pop());assert.deepEqual(state,before);
});
test('removing merges the selected bay and preserves fitting identities',()=>{
 const state=createEditorState(platform);state.w=83.6;state.n=2;state.profile={...state.profile,needs:need,growth:0,upper:'none'};
 state.secs[0]=[{id:'a',k:'folded',purpose:'folded',h:22.8}];state.secs[1]=[{id:'b',k:'folded',purpose:'folded',h:22.8}];
 const {commands,history}=setup(state);commands.changeSections(-1);
 assert.equal(state.n,1);assert.equal(history.length,1);assert.deepEqual(state.secs[0].map(it=>it.id),['a','b']);
 const g=createWardrobeGeometry(PLATFORM_STUDIO, ()=>state);assert.ok(scoreLayout(g.currentLayout().sections,g.plannerConfig(),state.dividers).metrics.valid);
});
test('a section split that cannot preserve fittings leaves the design and history untouched',()=>{
 const state=createEditorState(platform);state.n=3;
 state.secs[1]=[{id:'existing',k:'long',purpose:'long',h:175,x:0,y:0,w:(200-7.2)/3}];
 const before=structuredClone(state),{commands,history,reports,getChanges}=setup(state,1);
 commands.changeSections(1);
 assert.deepEqual(state,before);assert.equal(history.length,0);assert.equal(getChanges(),0);
 assert.match(reports.at(-1).message,/cannot preserve your fittings/);
});
test('failed or out-of-range changes leave layout and undo history untouched',()=>{
 const state=createEditorState(platform);state.w=53.6;state.n=1;state.secs[0]=[{k:'long',purpose:'long',h:175}];
 const before=structuredClone(state),{commands,history}=setup(state);
 commands.changeSections(1);assert.deepEqual(state,before);assert.equal(history.length,0);
 commands.changeSections(-1);assert.deepEqual(state,before);assert.equal(history.length,0);
});
test('empty wardrobes change immediately without engaging Auto design',()=>{
 const state=createEditorState(platform),{commands,history}=setup(state);
 commands.changeSections(1);assert.equal(state.n,2);assert.equal(history.length,1);
 assert.equal(state.proposal,null);assert.equal(state.profile.engaged,false);assert.equal(state.secs.flat().length,0);
});
test('section planning never writes live geometry or silently drops custom dividers',()=>{
 const state=createEditorState(platform);state.dividers=[{i:0,orientation:'horizontal',y:80,x0:0,x1:196.4}];
 const before=structuredClone(state),g=createWardrobeGeometry(PLATFORM_STUDIO, ()=>state);
 const plan=planSectionChange(state,0,1, g.plannerConfig());assert.ok(plan);assert.equal(plan.layout,null);assert.deepEqual(state,before);
 const {commands,history}=setup(state);commands.changeSections(1);
 assert.deepEqual(state,before);assert.equal(history.length,0);
});
test('splitting a section retains manually added item heights, purposes, finishes and vertical positions',()=>{
 const state=createEditorState(platform);state.w=163.6;state.n=1;
 state.secs[0]=[{id:'custom-drawer',k:'drawer',purpose:'small',h:24.6,x:0,y:15,w:160,f:'White'},
  {id:'custom-rail',k:'short',purpose:'short',h:106,x:0,y:60,w:160}];
 const before=structuredClone(state),{commands,history}=setup(state);commands.changeSections(1);
 assert.equal(state.n,2);assert.equal(history.length,1);
 assert.equal(state.secs.flat().length,2);
 for(const original of before.secs[0]){
  const current=state.secs.flat().find(it=>it.id===original.id);
  assert.ok(current);for(const key of ['id','k','purpose','h','y','f'])assert.equal(current[key],original[key],key);
 }
 assert.deepEqual(state.profile,before.profile);
});
test('a rejected split under a slope never runs a destructive shape refit',()=>{
 const state=createEditorState(platform);state.n=3;
 state.shape={template:'sloped',top:[{x:0,y:100},{x:200,y:230}]};
 state.secs[1]=[{id:'keep-me',k:'long',purpose:'long',h:175,x:0,y:0,w:(200-7.2)/3}];
 const before=structuredClone(state),{commands,history,getChanges}=setup(state,1);commands.changeSections(1);
 assert.deepEqual(state,before);assert.equal(history.length,0);assert.equal(getChanges(),0);
});
