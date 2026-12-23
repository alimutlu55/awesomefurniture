import { rememberEndPanels } from '../../layout/domain/kitchen/end-panels';
import { createInstallationReconciliation } from '../../layout/application/projects/installation-reconciliation';
import { installationKind } from '../../design/domain/kitchen/kitchen-units';
import { withFrontTypesPlaced, withPlacedFrontTypesUnset } from '../../furniture/domain/kitchen/fitting-fronts';
import type { ProjectDocument } from '../../design/domain/project/project';
import type { EditorScene, EditorState } from '../../editing/application/projects/editor-scene';
import type { EditorItem, EditorDivider } from '../../design/domain/wardrobe/editor-design';
import type { StoragePurpose } from '../../design/domain/wardrobe/wardrobe';
import { defaultNeeds } from '../../design/domain/wardrobe/possessions';
import { createStudio, DEFAULT_STARTING_ROOM, type BuiltInStudioId } from '../../design/domain/studio/studio-templates';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { MODS } from '../../furniture/domain/wardrobe/catalog.js';
import { horizontalDividerOrdinate, horizontalDividerUnderside, wardrobeDividerThickness, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { openFloorsOf } from '../../furniture/domain/wardrobe/open-floor';
import { savedFronts } from '../../furniture/domain/wardrobe/front-styles';
import { savedAsIs } from '../../design/domain/design-settings';
import { dividersPartDoors } from '../../furniture/domain/wardrobe/fronts-kept';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';

/** A fitting saved without a purpose takes its kind's starting purpose from the fittings registry. */
const purposeOf = (k: EditorItem['k']): StoragePurpose => MODS[k].purpose;
const toCanonical = (it: EditorItem, pos: { w: number; x0: number; y0: number }, id: string) => ({
  id, kind: it.k, purpose: it.purpose ?? purposeOf(it.k), width: pos.w, height: it.h,
  x: pos.x0, y: pos.y0, frontFacing: it.front ?? false, boxes: it.boxes ?? null,
  tiers: it.tiers ?? null, basketStyle: it.basketStyle ?? null, cargoMount: it.cargoMount ?? null,
  editorItem: structuredClone(it),
});
const fromCanonical = (it: any) => it.editorItem ? structuredClone(it.editorItem) : ({
  k: it.kind, h: it.height, w: it.width, x: it.x, y: it.y, purpose: it.purpose, front: it.frontFacing,
  ...(it.boxes === null ? {} : { boxes: it.boxes }),
  ...(it.tiers ? { tiers: it.tiers } : {}),
  ...(it.basketStyle ? { basketStyle: it.basketStyle } : {}),
  ...(it.cargoMount ? { cargoMount: it.cargoMount } : {}),
});

/** Editor scenes and saved projects mapped to each other under the studio's items. A piece's settings are saved and opened as
 * the list of settings says (design/domain/design-settings.ts): only those it calls `mapped` are named here. */
export function createEditorMapper({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createEditorMapper');
  const { reconcileInstallation } = createInstallationReconciliation({ studioCtx });

  function sceneToProject(project: ProjectDocument, scene: EditorScene): ProjectDocument {
   const {studio: _previousStudio,maxReach: _previousReach,...base}=project;
   return {...base, ...(scene.studio?{studio:structuredClone(scene.studio)}:{}), ...(scene.maxReach===undefined?{}:{maxReach:scene.maxReach}), wardrobes: scene.wardrobes.map(cabinet=>{
    // A fitting's hung front is saved with its type (fitting-fronts.ts).
    const s=withFrontTypesPlaced(studioCtx, cabinet.state), weights=s.wt.slice(0,s.n), total=weights.reduce((a,b)=>a+b,0);
    const widths=installationKind(s)?[s.w]:weights.map(w=>(s.w-(s.n+1)*wardrobePanelThickness(studioCtx, s))*w/total);
    const prefix=`${project.id}/cabinet/${cabinet.id}`;
    const {reachStd,engaged,...preferences}=s.profile, open=openFloorsOf(s);
    return {
     id:prefix,name:cabinet.name,dimensions:{width:s.w,height:s.h,depth:s.d},
     position:{x:cabinet.x,y:cabinet.y||0,z:cabinet.z},rotation:cabinet.angle,finish:s.fin,
     doors:s.doors==='hinged'?'solid' as const:s.doors,
     ...(s.materials?{materials:structuredClone(s.materials)}:{}),
     ...savedAsIs(s),
     ...(savedFronts(studioCtx,s.fronts, s)?{fronts:savedFronts(studioCtx,s.fronts, s)!}:{}),
     ...(dividersPartDoors(studioCtx,s)?{dividersPartDoors:true as const}:{}),
     preferences:{...preferences,budget:900},
     editorLayout:{cabinetId:cabinet.id,weights:structuredClone(s.wt),...(reachStd===undefined?{}:{reachStd}),
      ...(engaged===undefined?{}:{engaged}),...(s.reachLine===undefined?{}:{reachLine:s.reachLine}),...(s.doorHang===undefined?{}:{doorHang:s.doorHang}),proposal:structuredClone(s.proposal)},
     sections:widths.map((width,i)=>{
      const positions=WardrobePlanner.layoutSection(s.secs[i]!,width);
      return {id:`${prefix}/section/${i}`,width,...(open.has(i)?{openFloor:true as const}:{}),
       items:s.secs[i]!.map((it,j)=>toCanonical(it,positions[j]!,it.id??`${prefix}/section/${i}/item/${j}`)),
       dividers:s.dividers.filter(d=>d.i===i).map((d,j)=>({
        id:d.id??`${prefix}/section/${i}/divider/${j}`,orientation:d.orientation,
        x:d.orientation==='horizontal'?d.x0!:d.x!-wardrobeDividerThickness(studioCtx,s, d)/2,
        y:d.orientation==='horizontal'?horizontalDividerUnderside(d.y!):d.y0!,
        length:d.orientation==='horizontal'?d.x1!-d.x0!:d.y1!-d.y0!,
        thickness:wardrobeDividerThickness(studioCtx,s, d),
        editorDivider:structuredClone(d),
       })),
      };
     }),
    };
   })};
  }
  /** `startingRoom`: the business's (B81). With one, a project with nothing in it (no piece, no room, no reach) is no scene:
   * the editor model starts it in that room with its first piece (createEditorModel). */
  function projectToScene(project: ProjectDocument, startingRoom?: BuiltInStudioId): EditorScene | undefined {
   // A room whose wardrobes were all removed stays empty. An empty project with no room starts with the default room, so the user picks furniture to add.
   const reach = project.maxReach===undefined?{}:{maxReach:project.maxReach};
   if (!project.wardrobes.length) {
    if (startingRoom && !project.studio && !Object.keys(reach).length) return undefined;
    const empty: EditorScene = project.studio ? {wardrobes:[],activeWardrobe:0,nextWardrobeId:1,studio:structuredClone(project.studio)} : startingScene();
    return {...empty,...reach};
   }
   const wardrobes=project.wardrobes.map((w,index)=>{
    const layout=w.editorLayout;
    const {budget: _budget,...profile}=w.preferences;
    const secs=w.sections.map(s=>s.items.map(fromCanonical));
    while(secs.length<6)secs.push([]);
    const dividers:EditorDivider[]=w.sections.flatMap((s,i)=>s.dividers.map(d=>{
     if(d.editorDivider)return structuredClone(d.editorDivider);
     if(d.orientation==='vertical')return {i,orientation:d.orientation,x:d.x+d.thickness/2,y0:d.y,y1:d.y+d.length};
     return {i,orientation:d.orientation,x0:d.x,x1:d.x+d.length,y:horizontalDividerOrdinate(d.y)};
    }));
    const openFloors=w.sections.flatMap((s,i)=>s.openFloor?[i]:[]);
    const state:EditorState={
     w:w.dimensions.width,h:w.dimensions.height,d:w.dimensions.depth,n:w.sections.length,
     wt:layout?structuredClone(layout.weights):w.sections.map(s=>s.width).concat(Array(6).fill(100)).slice(0,6),
     secs,dividers,...(openFloors.length?{openFloors}:{}),fin:w.finish,doors:w.doors==='solid'?'hinged':w.doors,
     ...(w.materials?{materials:structuredClone(resolveMaterials(w))}:{}),
     ...savedAsIs(w),
     ...(w.fronts?{fronts:structuredClone(w.fronts)}:{}),
     // Projects saved before a possession existed get its default count.
     profile:{...profile,needs:{...defaultNeeds(),...profile.needs},...(layout?.reachStd===undefined?{}:{reachStd:layout.reachStd}),...(layout?.engaged===undefined?{}:{engaged:layout.engaged})},
     proposal:layout?structuredClone(layout.proposal):null,...(layout?.reachLine===undefined?{}:{reachLine:layout.reachLine}),...(layout?.doorHang===undefined?{}:{doorHang:layout.doorHang}),
     sel:0,item:-1,divider:-1,space:null,open:false,
    };
    // A hung front's type that is its fitting's follows its fitting again.
    return {id:layout?.cabinetId??index+1,name:w.name,x:w.position.x,y:w.position.y,z:w.position.z,angle:w.rotation,state:withPlacedFrontTypesUnset(studioCtx, state)};
   });
   const scene = {wardrobes,activeWardrobe:wardrobes[0]!.id,nextWardrobeId:Math.max(...wardrobes.map(w=>w.id))+1,...(project.studio?{studio:structuredClone(project.studio)}:{}),...reach};
   reconcileInstallation(scene);
   rememberEndPanels(studioCtx, scene.wardrobes);
   return scene;
  }

  /** Selection, open doors, and the next ID counter are transient UI state. */
  function sceneDesignKey(scene: EditorScene): string {
   return JSON.stringify(sceneToProject({schemaVersion:1,id:'comparison',name:'Comparison',units:'cm',wardrobes:[]}, scene));
  }
  return { sceneToProject, projectToScene, sceneDesignKey };
}

/** A new design, and what Reset returns to: a furnished-free room, no wardrobe, so the user picks the furniture to add.
 * `room`: the business's starting room (B81), the bedroom when it names none. */
export function startingScene(room: BuiltInStudioId = DEFAULT_STARTING_ROOM): EditorScene {
 return {wardrobes:[],activeWardrobe:0,nextWardrobeId:1,studio:createStudio(room)};
}
