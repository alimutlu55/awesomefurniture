import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import type { PlannerConfig } from '../../furniture/domain/planner/planner-types';
import { MODS } from '../../furniture/domain/wardrobe/catalog.js';
import { plannerMin } from '../../design/domain/wardrobe/fittings';
import { storageBoxSize } from '../../furniture/domain/planner/storage-boxes';
import { selectionContext,SELECTION_RULES as R } from './selection-config';
/** A purpose cannot bypass the limits of the storage it represents. Centimetres. */
export function storageHeightLimits(it:EditorItem,cfg:PlannerConfig) {
 const c=selectionContext(cfg),catalog=MODS[it.k];let min:number=plannerMin(it.k),max:number=catalog.mx;
 if(it.purpose==='reserve'){min=Math.max(min,15);max=Math.min(max,40);}
 if(it.k==='long')min=Math.max(min,(c.longDrop+R.hookAllowance+R.hemClearance)/10);
 if(it.k==='shelf'&&['folded','pants'].includes(it.purpose??'')){min=Math.max(min,MODS.folded.mn);max=Math.min(max,MODS.folded.mx);}
 if(it.k==='seasonal')min=Math.max(min,Math.ceil(storageBoxSize(cfg).height+c.shelf/10+R.removalGap/10));
 return {min,max};
}
