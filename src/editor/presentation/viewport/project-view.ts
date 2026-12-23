import type { ProjectDocument } from '../../../design/domain/project/project';
import { chooseInside, nothingChosen, type EditorScene } from '../../../editing/application/projects/editor-scene';
import type { EditorSession } from '../../../editing/application/editor-session';

/** Resolve canonical IDs into the working scene's transient selection only. */
export function applyViewportSession(project: ProjectDocument, scene: EditorScene, session: EditorSession): {focusOn: boolean; deep: boolean; pillOn: boolean} {
 const selection=session.selection;
 const index=selection?project.wardrobes.findIndex(w=>w.id===selection.wardrobeId):-1;
 const cabinet=scene.wardrobes[index],wardrobe=project.wardrobes[index];
 if(!cabinet||!wardrobe||!selection)return {focusOn:false,deep:false,pillOn:false};
 scene.activeWardrobe=cabinet.id;
 const sectionIndex=wardrobe.sections.findIndex(s=>s.id===selection.sectionId);
 cabinet.chosen={...nothingChosen(),bay:Math.max(0,sectionIndex)};
 const section=wardrobe.sections[sectionIndex];
 if(section){
  const divider=section.dividers.findIndex(d=>d.id===selection.dividerId);
  chooseInside(cabinet,{item:section.items.findIndex(it=>it.id===selection.itemId),
   ...(divider>=0?{divider:cabinet.state.dividers.map((d,i)=>({d,i})).filter(({d})=>d.i===sectionIndex)[divider]?.i??-1}:{})});
 }
 return {focusOn:true,deep:sectionIndex>=0,pillOn:sectionIndex>=0&&cabinet.chosen.item<0&&cabinet.chosen.divider<0};
}
