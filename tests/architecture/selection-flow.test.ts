import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEditorState} from '../../src/furniture/application/projects/editor-state';
import {createDesignCommands} from '../../src/planner/application/commands/design-commands';
import {createWardrobeGeometry} from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import {createPlannerService} from '../../src/planner/application/planner-service';
import {scoreLayout} from '../../src/planner/domain/layout-score';
import {createProject} from '../../src/design/domain/project/project';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { worked } from '../helpers/worked';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

test('selection preview applies existing items and divider cuts and persists with the score it was planned with',()=>{
 const state=createEditorState(platform),geometry=createWardrobeGeometry(PLATFORM_STUDIO, ()=>state),before=structuredClone(state);
 const p=createPlannerService(PLATFORM_STUDIO).generate(geometry.plannerConfig())[0]!;
 assert.ok(p&&p.breakdown);assert.deepEqual(state,before);
 createDesignCommands(PLATFORM_STUDIO, worked(()=>state), {}, { fittings: undefined, items: platform, limits: platform.limits }).applyProposal(p);
 // A bay whose open shelves would bend too far is applied in thicker boards (shelf-loads.test.ts); the plan is the same one.
 const planned=(items:readonly {k:string;purpose?:string|undefined;x?:number|undefined;w?:number|undefined}[])=>items.map(it=>[it.k,it.purpose,it.x,it.w]);
 assert.deepEqual(state.dividers.map(({thicknessMm:_mm,...d})=>d),p.dividers);assert.deepEqual(state.secs.slice(0,state.n).map(planned),p.sections.map(s=>planned(s.items)));
 for(let i=0;i<state.n;i++)assert.equal(geometry.sectionLayoutValid(i),true);
 const rating=scoreLayout(geometry.currentLayout().sections,geometry.plannerConfig(),state.dividers);
 assert.equal(rating.metrics.valid,true);assert.ok(Math.abs(rating.score-p.score)<.05,`${rating.score} as planned, ${p.score}`);
 const scene={wardrobes:[{id:1,name:'Selection',x:0,y:0,z:0,angle:0,state, chosen: nothingChosen()}],activeWardrobe:1,nextWardrobeId:2};
 const restored=projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('selection','Selection'), scene))))!;
 assert.deepEqual(restored.wardrobes[0]!.state.dividers,state.dividers);
 assert.deepEqual(restored.wardrobes[0]!.state.secs,state.secs);
});
test('bay autofill selects around existing fixed items and boards without replacing them',()=>{
 const state=createEditorState(platform);state.w=63.6;
 const pinned={id:'pinned',k:'drawer' as const,purpose:'folded' as const,h:26,x:0,y:64,w:60};
 const divider={i:0,orientation:'horizontal' as const,x0:0,x1:60,y:120};
 state.secs[0]=[pinned];state.dividers=[divider];
 state.profile.needs={short:0,long:0,pants:0,folded:12,shoes:2,small:6};
 createDesignCommands(PLATFORM_STUDIO, worked(()=>state), {}, { fittings: undefined, items: platform, limits: platform.limits }).autofill(0);
 assert.deepEqual(state.secs[0]!.find(it=>it.id==='pinned'),pinned);
 assert.ok(state.dividers.some(d=>JSON.stringify(d)===JSON.stringify(divider)));
 const geometry=createWardrobeGeometry(PLATFORM_STUDIO, ()=>state);assert.equal(geometry.sectionLayoutValid(0),true);
});

test('whole-wardrobe Auto design ignores occupied fittings, dividers and current bay widths',()=>{
 const state=createEditorState(platform);state.w=63.6;state.n=1;state.proposal=null;
 state.profile.needs={short:0,long:0,pants:0,folded:12,shoes:0,small:0};
 state.profile.growth=0;state.profile.upper='none';state.secs=Array.from({length:6},()=>[]);
 const geometry=createWardrobeGeometry(PLATFORM_STUDIO, ()=>state),service=createPlannerService(PLATFORM_STUDIO);
 const emptyConfig=geometry.plannerConfig(),emptyPlans=service.generate(emptyConfig);
 assert.ok(emptyPlans.length&&emptyPlans[0]!.complete);
 // Fully occupied, manually positioned storage contains no counted clothing.
 state.secs[0]=Array.from({length:7},(_,i)=>({k:'shelf',purpose:'reserve',x:0,y:i*31.2,w:60,h:31.2}));
 const occupied=structuredClone(state);
 assert.deepEqual(geometry.plannerConfig(),emptyConfig);
 assert.equal(service.has(geometry.plannerConfig()),true);
 assert.deepEqual(createPlannerService(PLATFORM_STUDIO).generate(geometry.plannerConfig()),emptyPlans);
 assert.deepEqual(state,occupied,'generating alternatives must not change the current wardrobe');
 state.dividers=[{i:0,orientation:'horizontal',x0:0,x1:60,y:100}];
 state.n=2;state.wt=[3,1,100,100,100,100];
 assert.deepEqual(geometry.plannerConfig(),emptyConfig);
 state.w=100;state.h=250;state.d=70;
 const resized=geometry.plannerConfig();
 assert.equal(resized.w,100);assert.equal(resized.h,250);assert.equal(resized.d,70);
 assert.equal(service.has(resized),false,'dimension changes must invalidate cached ideas');
});
