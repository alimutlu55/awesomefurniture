import type { EditorDivider } from '../../design/domain/wardrobe/editor-design';
import type { PlannerConfig,PlannerSection } from '../../furniture/domain/planner/planner-types';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { number,selectionContext,SELECTION_RULES as R } from './selection-config';
import { bayClearHeights } from './bay-ceilings';
import { shareMillimetres } from '../../basics/domain/geometry/millimetres';
import { horizontalDividerOrdinate } from '../../furniture/domain/wardrobe/carcass';
export interface OpenSpace {bay:number;x:number;y:number;w:number;h:number;depth:number}
export interface Rect {x:number;y:number;w:number;h:number}
/** Millimetres from a horizontal board's underside to its saved ordinate (`EditorDivider.y`, board-values.ts). The editor
 * keeps the underside there whatever the board's thickness, so the planner does too. */
const DATUM=horizontalDividerOrdinate(0)*10;
/** The saved ordinate (cm) of a horizontal board whose underside is `underside` mm above the interior floor. */
export const horizontalBoardAt=(underside:number)=>(underside+DATUM)/10;
/** A board's rectangle (mm) as the editor makes it: a horizontal board `shelf` thick, a vertical one `panel` thick
 * (wardrobeDividerThickness), from the piece being planned (selectionContext). */
export function boardRect(board:EditorDivider,{panel,shelf}:{readonly panel:number;readonly shelf:number}):Rect {
 return board.orientation==='horizontal'?{x:number(board.x0,0)*10,y:number(board.y,0)*10-DATUM,w:(number(board.x1,0)-number(board.x0,0))*10,h:shelf}
 :{x:number(board.x,0)*10-panel/2,y:number(board.y0,0)*10,w:panel,h:(number(board.y1,0)-number(board.y0,0))*10};
}
export function overlaps(a:Rect,b:Rect) {return a.x<b.x+b.w-.1&&b.x<a.x+a.w-.1&&a.y<b.y+b.h-.1&&b.y<a.y+a.h-.1;}
/** Disjoint rectangle subtraction; no overlap or double-counted remainder. */
export function subtract(space:OpenSpace,obstacle:Rect):OpenSpace[] {
 if(!overlaps(space,obstacle))return[space];
 const x0=Math.max(space.x,obstacle.x),x1=Math.min(space.x+space.w,obstacle.x+obstacle.w),y0=Math.max(space.y,obstacle.y),y1=Math.min(space.y+space.h,obstacle.y+obstacle.h);
 return [ {...space,h:y0-space.y}, {...space,y:y1,h:space.y+space.h-y1},
 {...space,x:space.x,y:y0,w:x0-space.x,h:y1-y0}, {...space,x:x1,y:y0,w:space.x+space.w-x1,h:y1-y0} ].filter(s=>s.w>.1&&s.h>.1);
}
export function createSpaceModel(cfg:PlannerConfig) {
 const c=selectionContext(cfg),fixed=cfg.fixedSections as PlannerSection[]|undefined;
 const widths=(fixed?.map(s=>s.width)??cfg.bayWidths as number[]|undefined)??[number(cfg.w,200)-c.panel/5];
 const sections:PlannerSection[]=widths.map((width,i)=>({width,items:structuredClone(fixed?.[i]?.items??[]),role:'Available space'}));
 const dividers=structuredClone((cfg.fixedDividers??[]) as EditorDivider[]);
 // Under a sloped or stepped top, a bay only has the height below its lowest point.
 const ceilings=bayClearHeights(cfg,widths);
 let spaces:OpenSpace[]=sections.map((s,bay)=>({bay,x:0,y:0,w:s.width*10,h:Math.min(c.height,ceilings?.[bay]??c.height),depth:c.depth}));
 sections.forEach((s,bay)=>{
  const obstacles:Rect[]=WardrobePlanner.layoutSection(s.items,s.width).map(p=>({x:p.x0*10,y:p.y0*10,w:p.w*10,h:p.h*10}));
  obstacles.push(...dividers.filter(d=>d.i===bay).map(d=>boardRect(d,c)));
  for(const obstacle of obstacles)spaces=spaces.flatMap(sp=>sp.bay===bay?subtract(sp,obstacle):[sp]);
 });
 return {sections,dividers,spaces};
}
/** Full-height natural divider choices are represented by existing section widths. */
export function partitionOptions(cfg:PlannerConfig):number[][] {
 if(cfg.fixedSections||cfg.bayWidths)return[createSpaceModel(cfg).sections.map(s=>s.width)];
 const c=selectionContext(cfg),outer=number(cfg.w,200)*10,max=Math.min(R.maxSections,Math.floor((outer-c.panel)/(R.minBay+c.panel))),out:number[][]=[];
 // Bays are cut in whole millimetres that add back up to the inner width exactly (shareMillimetres).
 const add=(ws:number[])=>{const mm=shareMillimetres(Math.round(ws.reduce((a,b)=>a+b,0)),ws).map(w=>w/10);if(ws.every(w=>w>=R.minBay-.1)&&!out.some(o=>JSON.stringify(o)===JSON.stringify(mm)))out.push(mm);};
 for(let n=1;n<=max;n++){
  const total=outer-(n+1)*c.panel;
  add(Array.from({length:n},()=>total/n));
  if(n>=3){const side=total/(n-.2);add(Array.from({length:n},(_,i)=>i===Math.floor(n/2)?side*.8:side));}
  for(const standard of R.widths){const remainder=total-standard*(n-1);if(remainder>=R.minBay){add([...Array.from({length:n-1},()=>standard),remainder]);if(n>1)add([remainder,...Array.from({length:n-1},()=>standard)]);}}
 }
 return out;
}

/** Bay widths drawn from what is to hang: a bay just wide enough for all the dresses (or shirts) at their spacing, up to
 * the rail's span, with the rest of the width beside it, on either side (the search fills bays in order, so the side
 * matters). A generic split rarely has that bay, and a wardrobe then holds half the coats it could. Centimetres. */
export function railPartitions(cfg:PlannerConfig):number[][] {
 if(cfg.fixedSections||cfg.bayWidths)return[];
 const c=selectionContext(cfg),outer=number(cfg.w,200)*10,out:number[][]=[];
 WardrobePlanner.configure(cfg);
 const front=c.depth<550,least=front?550:450;
 const targets=(['long','short'] as const).filter(k=>c.demand[k]>0).map(k=>{
  const span=k==='long'&&Number(cfg.coats)>0?R.coatSpan:R.railSpan;
  // Facing the front, a rail holds what the depth allows whatever its width: the narrowest bay that takes one.
  const need=front?least:Math.ceil((c.demand[k]*WardrobePlanner.geo.spacing(k)*10+30)/10)*10;
  return Math.min(span,Math.max(least,need));
 }).flatMap(t=>{
  // And the next standard width down, which leaves the other bay room for the rest of the list.
  const below=[...R.widths].reverse().find(w=>w<t-.1&&w>=least);
  return below===undefined?[t]:[t,below];
 });
 const add=(ws:number[])=>{if(ws.every(w=>w>=R.minBay-.1)){const mm=shareMillimetres(Math.round(ws.reduce((a,b)=>a+b,0)),ws).map(w=>w/10);if(!out.some(o=>JSON.stringify(o)===JSON.stringify(mm)))out.push(mm);}};
 for(const n of [2,3]){
  const total=outer-(n+1)*c.panel;
  // Where the width wanted leaves the other bays too little, the widest rail bay that leaves each its least.
  for(const want of targets){const t=Math.min(want,total-(n-1)*R.minBay);if(t<least-.1)continue;
   const rest=total-t;add([t,...Array.from({length:n-1},()=>rest/(n-1))]);add([...Array.from({length:n-1},()=>rest/(n-1)),t]);}
  if(n===3&&targets.length>=2){const [a,b]=[targets[0]!,targets.find(t=>t!==targets[0]&&targets.indexOf(t)>=(targets.length>2?2:1))!],rest=total-a-b;add([a,b,rest]);add([rest,b,a]);add([a,rest,b]);}
 }
 return out;
}

/** Rectangle subtraction can split one clear column at unrelated item heights.
 * Join touching remainders before deciding what can fit; never cross a board. */
export function mergeAdjacentSpaces(input:readonly OpenSpace[]):OpenSpace[] {
 const spaces=input.map(s=>({...s}));
 const near=(a:number,b:number)=>Math.abs(a-b)<.1;
 let changed=true;
 while(changed){
  changed=false;
  outer:for(let i=0;i<spaces.length;i++)for(let j=i+1;j<spaces.length;j++){
   const a=spaces[i]!,b=spaces[j]!;
   if(a.bay!==b.bay||!near(a.depth,b.depth))continue;
   if(near(a.x,b.x)&&near(a.w,b.w)&&(near(a.y+a.h,b.y)||near(b.y+b.h,a.y))){a.y=Math.min(a.y,b.y);a.h+=b.h;}
   else if(near(a.y,b.y)&&near(a.h,b.h)&&(near(a.x+a.w,b.x)||near(b.x+b.w,a.x))){a.x=Math.min(a.x,b.x);a.w+=b.w;}
   else continue;
   spaces.splice(j,1);changed=true;break outer;
  }
 }
 return spaces;
}
