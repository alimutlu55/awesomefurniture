import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from '../../src/design/domain/project/project';
import { createEditorSession } from '../../src/editing/application/editor-session';
import { createThreeViewport } from '../../src/view-3d/presentation/three-viewport';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
const platform = studioContext(platformCatalog());

test('viewport forwards the document/session, resizes and disposes its mount once',()=>{
 const calls: unknown[]=[];
 const viewport=createThreeViewport({renderModel:(...args)=>calls.push(args),resizeSurface:(...args)=>calls.push(args),disposeResources:()=>calls.push('disposed')});
 const project=createProject('p','Wardrobe'),session=createEditorSession();
 viewport.render(project,session);viewport.resize(390,844);viewport.dispose();viewport.dispose();
 assert.deepEqual(calls,[[project,session],[390,844],'disposed']);
 assert.throws(()=>viewport.render(project,session),/disposed/);
});

test('canonical selection restores transient viewport context without altering the design',async()=>{
 const {applyViewportSession}=await import('../../src/editor/presentation/viewport/project-view');
 const {createEditorState}=await import('../../src/furniture/application/projects/editor-state');
 const { createEditorMapper }=await import('../../src/saving/application/editor-mapper');
 const { sceneToProject, sceneDesignKey } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
 const state=createEditorState(platform);state.secs[0]=[{id:'item-1',k:'drawer',h:22}];
 const scene={wardrobes:[{id:2,name:'Bedroom',x:0,y:0,z:0,angle:0,state, chosen: nothingChosen()}],activeWardrobe:2,nextWardrobeId:3};
 const project=sceneToProject(createProject('p','Project'), scene),wardrobe=project.wardrobes[0]!,section=wardrobe.sections[0]!;
 const before=sceneDesignKey(scene);
 const flags=applyViewportSession(project,scene,{...createEditorSession(),selection:{wardrobeId:wardrobe.id,sectionId:section.id,itemId:'item-1',dividerId:null}});
 assert.equal(scene.wardrobes[0]!.chosen.item,0);assert.equal(flags.deep,true);assert.equal(flags.focusOn,true);
 assert.equal(sceneDesignKey(scene),before);
});
