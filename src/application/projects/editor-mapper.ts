import { rememberEndPanels } from '../../domain/kitchen/end-panels';
import { createInstallationReconciliation } from './installation-reconciliation';
import { installationKind } from '../../domain/kitchen/kitchen-units';
import { withFrontTypesPlaced, withPlacedFrontTypesUnset } from '../../domain/kitchen/fitting-fronts';
import type { ProjectDocument } from '../../domain/project/project';
import type { EditorScene, EditorState } from './editor-scene';
import type { EditorItem, EditorDivider } from '../../domain/wardrobe/editor-design';
import type { StoragePurpose } from '../../domain/wardrobe/wardrobe';
import { defaultNeeds } from '../../domain/wardrobe/possessions';
import { createStudio, DEFAULT_STARTING_ROOM, type BuiltInStudioId } from '../../domain/studio/studio-templates';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { MODS } from '../../domain/wardrobe/catalog.js';
import { horizontalDividerOrdinate, horizontalDividerUnderside, wardrobeDividerThickness, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { cableBoardsIn, cableSetting } from '../../domain/wardrobe/cable-hole';
import { openFloorsOf } from '../../domain/wardrobe/open-floor';
import { savedFronts } from '../../domain/wardrobe/front-styles';
import { dividersPartDoors } from '../../domain/wardrobe/fronts-kept';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/** A piece's construction copied, with its own methods record (B26), so the saved and the editor's never share it. */
const copyConstruction = <C extends { readonly methods?: Readonly<Record<string, string>> | undefined }>(construction: C): C =>
  ({ ...construction, ...(construction.methods ? { methods: { ...construction.methods } } : {}) });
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

/** Editor scenes and saved projects mapped to each other under the studio's items. */
export function createEditorMapper({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createEditorMapper');
  const { reconcileInstallation } = createInstallationReconciliation({ studioCtx });

  function sceneToProject(project: ProjectDocument, scene: EditorScene): ProjectDocument {
   const {studio: _previousStudio,maxReach: _previousReach,personHeight: _previousPerson,...base}=project;
   return {...base, ...(scene.studio?{studio:structuredClone(scene.studio)}:{}), ...(scene.maxReach===undefined?{}:{maxReach:scene.maxReach}), ...(scene.personHeight===undefined?{}:{personHeight:scene.personHeight}), wardrobes: scene.wardrobes.map(cabinet=>{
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
     ...(s.construction?{construction:copyConstruction(s.construction)}:{}),
     ...(savedFronts(studioCtx,s.fronts, s)?{fronts:savedFronts(studioCtx,s.fronts, s)!}:{}),
     ...(s.plinthHeight===undefined?{}:{plinthHeight:s.plinthHeight}), ...(s.cornerStrip===undefined?{}:{cornerStrip:s.cornerStrip}),
     ...(s.plinthSetback===undefined?{}:{plinthSetback:s.plinthSetback}),
     ...(s.stands===undefined?{}:{stands:s.stands}), ...(s.drawerFronts===undefined?{}:{drawerFronts:s.drawerFronts}), ...(s.onTop===undefined?{}:{onTop:s.onTop}),
     ...(s.wallStrips===undefined?{}:{wallStrips:{...s.wallStrips}}), ...(s.stripsWider===undefined?{}:{stripsWider:{...s.stripsWider}}),
     ...(s.skirtingCut===undefined?{}:{skirtingCut:{...s.skirtingCut}}),
     ...(dividersPartDoors(studioCtx,s)?{dividersPartDoors:true as const}:{}),
     ...(s.leftPanelThickness===undefined?{}:{leftPanelThickness:s.leftPanelThickness}),
     ...(s.rightPanelThickness===undefined?{}:{rightPanelThickness:s.rightPanelThickness}),
     ...(s.endPanelSides===undefined?{}:{endPanelSides:[...s.endPanelSides]}),
     ...(s.endPanelThickness===undefined?{}:{endPanelThickness:s.endPanelThickness}),
     ...(s.fridgeSplit===undefined?{}:{fridgeSplit:s.fridgeSplit}),
     ...(s.ventilationWidth===undefined?{}:{ventilationWidth:s.ventilationWidth}), ...(s.ventilationHeight===undefined?{}:{ventilationHeight:s.ventilationHeight}),
     ...(s.frontThickness===undefined?{}:{frontThickness:s.frontThickness}), ...(s.worktopThickness===undefined?{}:{worktopThickness:s.worktopThickness}), ...(s.hobKind===undefined?{}:{hobKind:s.hobKind}),
     preferences:{...preferences,budget:900},...(s.usedBy?{usedBy:{...s.usedBy}}:{}),
     ...(s.shape?{shape:structuredClone(s.shape)}:{}),...(s.corners?{corners:structuredClone(s.corners)}:{}),
     ...(s.product?{product:s.product}:{}),...(s.unit?{unit:s.unit}:{}),...(s.unitType?{unitType:s.unitType}:{}),
     ...(s.piecePreset?{piecePreset:s.piecePreset}:{}),
     editorLayout:{cabinetId:cabinet.id,weights:structuredClone(s.wt),...(reachStd===undefined?{}:{reachStd}),
      ...(engaged===undefined?{}:{engaged}),...(s.reachLine===undefined?{}:{reachLine:s.reachLine}),...(s.doorHang===undefined?{}:{doorHang:s.doorHang}),proposal:structuredClone(s.proposal)},
     sections:widths.map((width,i)=>{
      const positions=WardrobePlanner.layoutSection(s.secs[i]!,width);
      return {id:`${prefix}/section/${i}`,width,...(open.has(i)?{openFloor:true as const}:{}),...(cableBoardsIn(s,i).length?{cableHoles:[...cableBoardsIn(s,i)]}:{}),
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
  /** `startingRoom`: the business's (B81). With one, a project with nothing in it (no piece, no room, no reach, no person's height) is no scene:
   * the editor model starts it in that room with its first piece (createEditorModel). */
  function projectToScene(project: ProjectDocument, startingRoom?: BuiltInStudioId): EditorScene | undefined {
   // A room whose wardrobes were all removed stays empty. An empty project with no room starts with the default room, so the user picks furniture to add.
   const person = {...(project.maxReach===undefined?{}:{maxReach:project.maxReach}), ...(project.personHeight===undefined?{}:{personHeight:project.personHeight})};
   if (!project.wardrobes.length) {
    if (startingRoom && !project.studio && !Object.keys(person).length) return undefined;
    const empty: EditorScene = project.studio ? {wardrobes:[],activeWardrobe:0,nextWardrobeId:1,studio:structuredClone(project.studio)} : startingScene();
    return {...empty,...person};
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
    const openFloors=w.sections.flatMap((s,i)=>s.openFloor?[i]:[]), cableHoles=cableSetting(w.sections.length,w.sections.flatMap((s,bay)=>(s.cableHoles??[]).map(board=>({bay,in:board}))));
    const state:EditorState={
     w:w.dimensions.width,h:w.dimensions.height,d:w.dimensions.depth,n:w.sections.length,
     wt:layout?structuredClone(layout.weights):w.sections.map(s=>s.width).concat(Array(6).fill(100)).slice(0,6),
     secs,dividers,...(openFloors.length?{openFloors}:{}),...(cableHoles?{cableHoles}:{}),fin:w.finish,doors:w.doors==='solid'?'hinged':w.doors,
     ...(w.materials?{materials:structuredClone(resolveMaterials(w))}:{}),
     ...(w.construction?{construction:copyConstruction(w.construction)}:{}),
     ...(w.fronts?{fronts:structuredClone(w.fronts)}:{}),
     ...(w.plinthHeight===undefined?{}:{plinthHeight:w.plinthHeight}), ...(w.cornerStrip===undefined?{}:{cornerStrip:w.cornerStrip}),
     ...(w.plinthSetback===undefined?{}:{plinthSetback:w.plinthSetback}),
     ...(w.stands===undefined?{}:{stands:w.stands}), ...(w.drawerFronts===undefined?{}:{drawerFronts:w.drawerFronts}), ...(w.onTop===undefined?{}:{onTop:w.onTop}),
     ...(w.wallStrips===undefined?{}:{wallStrips:{...w.wallStrips}}), ...(w.stripsWider===undefined?{}:{stripsWider:{...w.stripsWider}}),
     ...(w.skirtingCut===undefined?{}:{skirtingCut:{...w.skirtingCut}}),
     ...(w.leftPanelThickness===undefined?{}:{leftPanelThickness:w.leftPanelThickness}),
     ...(w.rightPanelThickness===undefined?{}:{rightPanelThickness:w.rightPanelThickness}),
     ...(w.endPanelSides===undefined?{}:{endPanelSides:[...w.endPanelSides]}),
     ...(w.endPanelThickness===undefined?{}:{endPanelThickness:w.endPanelThickness}),
     ...(w.fridgeSplit===undefined?{}:{fridgeSplit:w.fridgeSplit}),
     ...(w.ventilationWidth===undefined?{}:{ventilationWidth:w.ventilationWidth}), ...(w.ventilationHeight===undefined?{}:{ventilationHeight:w.ventilationHeight}),
     ...(w.frontThickness===undefined?{}:{frontThickness:w.frontThickness}), ...(w.worktopThickness===undefined?{}:{worktopThickness:w.worktopThickness}), ...(w.hobKind===undefined?{}:{hobKind:w.hobKind}),
     // Projects saved before a possession existed get its default count.
     profile:{...profile,needs:{...defaultNeeds(),...profile.needs},...(layout?.reachStd===undefined?{}:{reachStd:layout.reachStd}),...(layout?.engaged===undefined?{}:{engaged:layout.engaged})},
     ...(w.usedBy?{usedBy:{...w.usedBy}}:{}),
     proposal:layout?structuredClone(layout.proposal):null,...(layout?.reachLine===undefined?{}:{reachLine:layout.reachLine}),...(layout?.doorHang===undefined?{}:{doorHang:layout.doorHang}),
     ...(w.shape?{shape:structuredClone(w.shape)}:{}),...(w.corners?{corners:structuredClone(w.corners)}:{}),
     ...(w.product?{product:w.product}:{}),...(w.unit?{unit:w.unit}:{}),...(w.unitType?{unitType:w.unitType}:{}),
     ...(w.piecePreset?{piecePreset:w.piecePreset}:{}),
     sel:0,item:-1,divider:-1,space:null,open:false,
    };
    // A hung front's type that is its fitting's follows its fitting again.
    return {id:layout?.cabinetId??index+1,name:w.name,x:w.position.x,y:w.position.y,z:w.position.z,angle:w.rotation,state:withPlacedFrontTypesUnset(studioCtx, state)};
   });
   const scene = {wardrobes,activeWardrobe:wardrobes[0]!.id,nextWardrobeId:Math.max(...wardrobes.map(w=>w.id))+1,...(project.studio?{studio:structuredClone(project.studio)}:{}),...person};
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
