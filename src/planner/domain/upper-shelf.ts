import type { PlannerConfig } from '../../furniture/domain/planner/planner-types';
import type { OpenSpace } from './selection-spaces';
import { selectionContext,SELECTION_RULES as R,CATEGORIES } from './selection-config';
import { storageBoxSize } from '../../furniture/domain/planner/storage-boxes';
import { MODS } from '../../furniture/domain/wardrobe/catalog.js';

/** Cabinet-wide datum chosen before fitting individual bays (millimetres from
 * the internal floor). Rail-to-shelf allowance protects reachable hanging. */
export function upperShelfHeight(cfg:PlannerConfig):number|undefined {
 const c=selectionContext(cfg);
 if(cfg.fixedSections||cfg.upper==='none'||!CATEGORIES.some(k=>c.demand[k]>0))return undefined;
 const minimum=Math.max(MODS.seasonal.mn*10,Math.ceil(storageBoxSize(cfg).height+c.shelf/10+R.removalGap/10)*10);
 const longMinimum=Math.max(MODS.long.mn*10,c.longDrop+R.hookAllowance+R.hemClearance);
 const reachableLong=c.demand.long>0&&longMinimum<=MODS.long.mx*10&&longMinimum+c.base-60<=c.reach;
 const lowest=Math.max(c.reach-c.base,reachableLong?longMinimum:0),highest=c.height-minimum;
 if(highest<lowest)return undefined;
 // Shoe-dominant cabinets need their highest daily shelf at reach, whereas a
 // hanging rail sits 6 cm below its compartment top. Reserving that rail offset
 // above shoe stacks strands a slit that cannot be absorbed without losing access.
 const shelfDominant=c.demand.shoes>c.demand.short+c.demand.long;
 const railAllowance=(shelfDominant?0:60)+(cfg.allowLift===true&&c.demand.short>0?650:0);
 const preferred=Math.min(highest,Math.max(lowest,c.reach-c.base+railAllowance));
 return wholeBoxBands(preferred,lowest,highest,c.height,minimum,MODS.seasonal.mx*10);
}

/** The band above the line is filled with box compartments, each between `least` and `most` tall. A band taller than
 * n compartments can be but shorter than n + 1 need (65–68 cm under the platform's 65 cm compartment and 30 cm boxes)
 * can take neither, and leaves a strip under the top that no fitting fills: the line moves the least it must, down
 * first (hanging below it keeps its rail within reach), never past `lowest` or `highest`. Millimetres. */
export function wholeBoxBands(preferred:number,lowest:number,highest:number,height:number,least:number,most:number):number {
 const fits=(line:number)=>{const band=height-line;for(let n=Math.max(1,Math.ceil(band/most-1e-6));n*least<=band+.1;n++)if(n*most>=band-.1)return true;return false;};
 if(fits(preferred)||!(least>0&&most>=least))return preferred;
 const band=height-preferred,n=Math.floor(band/most);
 const down=height-(n+1)*least,up=height-n*most;
 const options=[down,up].filter(line=>line>=lowest-.1&&line<=highest+.1&&fits(line)).sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred)||a-b);
 return options[0]??preferred;
}

/** A planning boundary, not an obstacle. Both sides stay usable but no generated
 * fitting may straddle the common shelf line. Actual fittings supply its boards. */
export function upperShelfSpaces(spaces:readonly OpenSpace[],cfg:PlannerConfig):OpenSpace[] {
 const height=upperShelfHeight(cfg);
 if(height===undefined)return [...spaces];
 return spaces.flatMap(sp=>height>sp.y+.1&&height<sp.y+sp.h-.1
  ? [{...sp,h:height-sp.y},{...sp,y:height,h:sp.y+sp.h-height}]:[sp]);
}
