import type { PlannerConfig, PlannerSection } from '../../furniture/domain/planner/planner-types';
import type { PlannerProposal } from './planner-proposal';
import type { EditorDivider } from '../../design/domain/wardrobe/editor-design';
import { WardrobePlanner as physical } from '../../furniture/domain/planner/wardrobe-planner.js';
import { CATEGORIES,selectionContext,SELECTION_RULES as R,clamp } from './selection-config';
import type { Demand } from './selection-config';
import { SHELF_POSSESSIONS,shelfPossession,unitsOnShelf } from '../../design/domain/wardrobe/possessions';
import { createSpaceModel,horizontalBoardAt,partitionOptions } from './selection-spaces';
import type { OpenSpace } from './selection-spaces';
import { recoverStorageSpace } from './selection-recovery';
import { finishStorageCompartments,unassignedSpaceWarnings } from './storage-compartments';
import { completeStorageEnvelope,hasUnassignedCompartment,headroomOnly } from './storage-envelope';
import { upperShelfHeight,upperShelfSpaces } from './upper-shelf';
import { finalizeSelection } from './selection-finalize';
import { modulesFor } from './selection-modules';
import { scoreLayout } from './layout-score';
import { heroMetrics } from './design-hero-metrics';
import { selectConcepts,strategyModules,candidateKey,conceptRoleOptions,conceptAllows } from './design-archetypes';
import type { DesignArchetype,CandidateCache,ConceptRole } from './design-archetypes';
import { purposeName,PURPOSE } from '../../furniture/domain/wardrobe/catalog.js';
import { plannerTakes } from './planner-fittings';
import type { StudioContext } from '../../catalogue/domain/studio-context';
export {scoreLayout} from './layout-score';
interface Ranked {inventory?:PlannerProposal['inventory'];complete:boolean;score:number;partCount:number;positionSum:number;id:string;metrics?:{coverage:Record<string,number>}}
export function rankStoragePlans<T extends Ranked>(plans:readonly T[]):T[] {
 return [...plans].sort((a,b)=>(a.inventory&&b.inventory?(Number(b.inventory.complete)-Number(a.inventory.complete)||(b.inventory.served??0)-(a.inventory.served??0)||b.inventory.coverage-a.inventory.coverage||b.inventory.weakest-a.inventory.weakest):0)||Number(b.complete)-Number(a.complete)||(!a.complete&&!b.complete?(b.metrics?.coverage.total??0)-(a.metrics?.coverage.total??0):0)||b.score-a.score||a.partCount-b.partCount||a.positionSum-b.positionSum||a.id.localeCompare(b.id));
}
export type SelectionProposal=PlannerProposal & ReturnType<typeof scoreLayout> & {structureKey:string;dividers:EditorDivider[];conceptRoles:ConceptRole[]};
interface State {roles:ConceptRole[];sections:PlannerSection[];dividers:EditorDivider[];spaces:OpenSpace[];capacity:Demand;boxes:number;value:number;id:string;parts:number}
const keyOf=(s:Pick<State,'sections'|'dividers'>)=>JSON.stringify([s.sections.map(b=>[b.width,b.items]),s.dividers]);
export function structureKey(sections:readonly PlannerSection[],dividers:readonly EditorDivider[]=[]) {
 // Ignore centimetre-level slack changes; retain bay roles, fitting order and cuts.
 const bays=sections.map(s=>[Math.round(s.width/10),s.items.filter(it=>!['void','seasonal'].includes(it.k)).map(it=>[it.k,it.purpose,Math.round((it.x??0)/10)])]);
 return [JSON.stringify([bays,dividers.map(d=>[d.i,d.orientation])]),JSON.stringify([[...bays].reverse(),dividers.map(d=>[sections.length-1-d.i,d.orientation])])].sort()[0]!;
}
/** Select a fitting for each clear remainder, with a bounded deterministic beam. */
/** `headroom`: also keep a layout that leaves open only strips no fitting can take under a top or a board (the planner
 * asks for these only when furnished layouts lose something asked for: selection-planner.ts). */
export function searchStorageLayouts(studioCtx: StudioContext,cfg:PlannerConfig, strategy?:DesignArchetype,cache:CandidateCache=new Map(),limit=R.candidateCount,compact=true,headroom=false):SelectionProposal[] {
 const c=selectionContext(cfg),targetBoxes=physical.seasonalAllowance(cfg),finished:State[]=[];
 // Low pieces (chests, sideboards, TV units) are planned too: only a space too small for any fitting is not.
 if(c.height<R.minHeight||c.depth<R.minDepth)return[];
 const fixed=cfg.fixedSections!==undefined,states:State[]=[];
 for(const widths of selectConcepts(partitionOptions(cfg),strategy,cfg)){
  const model=createSpaceModel({...cfg,bayWidths:widths}),metrics=physical.analyze(model.sections,cfg);
  const datum=upperShelfHeight(cfg);
  // Reserve the upper band; its boxes are finalized after daily inventory.
  model.spaces=upperShelfSpaces(model.spaces,cfg).filter(sp=>datum===undefined||sp.y<datum-.1);
  if(fixed&&!scoreLayout(model.sections,cfg,model.dividers).metrics.valid)return[];
  for(const roles of conceptRoleOptions(widths,strategy,cfg))states.push({...model,roles,capacity:Object.fromEntries(CATEGORIES.map(k=>[k,metrics.capacities[k]??0])) as Demand,boxes:metrics.capacities.seasonalBoxes??0,value:0,id:JSON.stringify([widths,roles]),parts:model.sections.reduce((n,s)=>n+s.items.length,0)+model.dividers.length});
 }
 const requested=CATEGORIES.filter(k=>c.demand[k]>0),rail=(k:typeof CATEGORIES[number])=>k==='short'||k==='long';
 // The least height each category takes, millimetres.
 const least=Object.fromEntries(CATEGORIES.map(k=>[k,k==='short'?1000:k==='long'?c.longDrop+R.hookAllowance+R.hemClearance:
  k==='pants'?224:k==='folded'?224:k==='small'?128:shelfPossession(k)?shelfPossession(k)!.holder.height*10:192])) as Demand;
 const progress=(s:State)=>{
  const coverage=requested.reduce((n,k)=>n+Math.min(1,s.capacity[k]/c.demand[k]),0)/Math.max(1,requested.length);
  const hosts=(sp:OpenSpace,k:typeof CATEGORIES[number],h=sp.h)=>h>=least[k]&&sp.w>=(rail(k)?450:250)&&sp.y+least[k]+c.base-(rail(k)?60:0)<=c.reach;
  const possible=(k:typeof CATEGORIES[number])=>s.spaces.reduce((n,sp)=>{
   const minimum=least[k];
   if(!hosts(sp,k))return n;
   const w=sp.w/10;
   const cap=k==='short'||k==='long'?physical.geo.hangCount(w,c.depth<550,c.depth/10,k):k==='pants'?Math.max(1,Math.floor((w-3)/physical.geo.foldW()))*6:k==='folded'?physical.geo.foldStacks(w,true)*6:k==='small'?physical.geo.smallCount(w,c.depth/10,12.8):shelfPossession(k)?unitsOnShelf(shelfPossession(k)!.holder,w):physical.geo.shoePairs(w);
   return n+cap*Math.max(1,Math.floor(sp.h/minimum));
  },0);
  // Every category asked for that has some storage: a trade-off may hold fewer of something, never none of it.
  const served=requested.filter(k=>s.capacity[k]>0).length/Math.max(1,requested.length);
  // The categories still without storage, packed together at their least height into the room left (rails first):
  // each space checked on its own would promise a rail and shoe tiers in a height that holds only one of them.
  const left=s.spaces.map(sp=>sp.h);
  const waiting=requested.filter(k=>s.capacity[k]<=0).sort((a,b)=>Number(rail(b))-Number(rail(a))||least[b]-least[a]);
  const fits=waiting.filter(k=>{const at=s.spaces.findIndex((sp,i)=>hosts(sp,k,left[i]!));if(at<0)return false;left[at]!-=least[k];return true;}).length;
  const servable=(requested.length-waiting.length+fits)/Math.max(1,requested.length);
  const optimistic=requested.reduce((n,k)=>n+Math.min(1,(s.capacity[k]+possible(k))/c.demand[k]),0)/Math.max(1,requested.length);
  const railDemand=Math.max(0,c.demand.short-s.capacity.short)*physical.geo.spacing('short')+Math.max(0,c.demand.long-s.capacity.long)*physical.geo.spacing('long');
  const railWidth=s.spaces.filter(sp=>sp.h>=1000&&sp.w>=450&&sp.y+1000+c.base-60<=c.reach).reduce((n,sp)=>n+Math.max(0,sp.w/10-3),0);
  const railFeasibility=railDemand?Math.min(1,railWidth/railDemand):1;
  const regular=s.sections.reduce((n,b)=>n+Math.max(...R.widths.map(w=>clamp(1-Math.abs(w-b.width*10)/300))),0)/s.sections.length;
  const totalArea=s.sections.reduce((n,b)=>n+b.width*10*c.height,0);
  const assignedArea=s.sections.reduce((n,b)=>n+b.items.filter(it=>it.k!=='void').reduce((area,it)=>area+(it.w??b.width)*10*it.h*10,0),0);
  const pendingArea=s.spaces.reduce((n,sp)=>n+sp.w*sp.h,0);
  const abandoned=Math.max(0,totalArea-assignedArea-pendingArea)/Math.max(1,totalArea);
  const redundant=requested.reduce((n,k)=>n+Math.max(0,s.capacity[k]/c.demand[k]-1),0)/Math.max(1,requested.length);
  return -abandoned*50-redundant*8+(served+servable)*R.servedWeight+coverage*80+optimistic*40+railFeasibility*20+Math.log1p(Math.max(0,s.value))*(strategy?.hero?2:.2)+regular*.5+s.boxes*.02-s.parts*.01;
 };
 // Each state's progress is computed once, not in every comparison of the sort (same order, a fraction of the work).
 const byProgress=<T extends State>(list:T[],tie:(a:T,b:T)=>number)=>{const value=new Map(list.map(s=>[s,progress(s)]));return list.sort((a,b)=>value.get(b)!-value.get(a)!||tie(a,b));};
 let beam=byProgress(states,(a,b)=>a.id.localeCompare(b.id));
 // Retain width strategies initially; the first expansion may discover their fit.
 for(let step=0;step<R.maxSteps&&beam.length;step++){
  const expanded:State[]=[];
  for(const state of beam){
   if(!state.spaces.length||state.parts>=R.maxParts){finished.push({...state,spaces:[]});continue;}
   const unmet=Object.fromEntries(CATEGORIES.map(k=>[k,Math.max(0,c.demand[k]-state.capacity[k])])) as Demand;
   const options=state.spaces.map(sp=>{const seasonal=Math.max(0,targetBoxes-state.boxes),key=JSON.stringify([compact,candidateKey(sp,unmet,seasonal)]);
    let candidates=cache.get(key);if(!candidates){candidates=modulesFor(studioCtx,sp,unmet,cfg,seasonal, compact);cache.set(key,candidates);}
    return {sp,modules:strategyModules(candidates,strategy,cfg).filter(m=>conceptAllows(m.items,state.roles[sp.bay]))};});
   options.sort((a,b)=>a.modules.length-b.modules.length||b.sp.h-a.sp.h||a.sp.bay-b.sp.bay||a.sp.y-b.sp.y||a.sp.x-b.sp.x);
   const choice=options[0]!,remaining=state.spaces.filter(sp=>sp!==choice.sp);
   // Empty is an explicit terminal decision for this space, not a fake fitting.
   expanded.push({...state,spaces:remaining,id:state.id+'e'});
   // Natural vertical and horizontal board cuts use the existing divider model.
   const sp=choice.sp;
   for(const cut of R.widths){
    if(cut<R.minBay||sp.w-cut-c.panel<R.minBay||state.dividers.length>=R.maxSections)continue;
    expanded.push({...state,dividers:[...state.dividers,{i:sp.bay,orientation:'vertical',x:(sp.x+cut+c.panel/2)/10,y0:sp.y/10,y1:(sp.y+sp.h)/10}],
     spaces:[...remaining,{...sp,w:cut},{...sp,x:sp.x+cut+c.panel,w:sp.w-cut-c.panel}],parts:state.parts+1,id:state.id+'v'+cut});
   }
   if(sp.w<=c.shelfSpan)for(const pitch of [R.grid*Math.ceil(c.reach*.2/R.grid),R.grid*Math.ceil(c.reach*.4/R.grid)]){
    if(pitch<=sp.y+R.minBay||pitch+c.shelf>=sp.y+sp.h-R.minBay||state.dividers.length>=R.maxSections)continue;
    expanded.push({...state,dividers:[...state.dividers,{i:sp.bay,orientation:'horizontal',x0:sp.x/10,x1:(sp.x+sp.w)/10,y:horizontalBoardAt(pitch)}],
     spaces:[...remaining,{...sp,h:pitch-sp.y},{...sp,y:pitch+c.shelf,h:sp.y+sp.h-pitch-c.shelf}],parts:state.parts+1,id:state.id+'h'+pitch});
   }
   for(const module of choice.modules){
    const sections=state.sections.map((s,bay)=>bay===sp.bay?{...s,items:[...s.items,...module.items]}:s);
    const below=module.offset??0,remainder=choice.sp.h-below-module.height;
    const spaces=[...remaining,...(below>.1?[{...choice.sp,h:below}]:[]),...(remainder>.1?[{...choice.sp,y:choice.sp.y+below+module.height,h:remainder}]:[])];
    const capacity=Object.fromEntries(CATEGORIES.map(k=>[k,state.capacity[k]+module.capacity[k]])) as Demand;
    expanded.push({...state,sections,spaces,capacity,boxes:state.boxes+module.seasonalBoxes,value:state.value+module.value,parts:state.parts+module.items.length,id:state.id+JSON.stringify(module.items.map(it=>[it.k,it.h,it.purpose]))});
   }
  }
  byProgress(expanded,(a,b)=>a.parts-b.parts||a.id.localeCompare(b.id));
  // Best first, each design once and few of one shape, until the beam is full: a quarter of it at most is kept for
  // sketches with a long-garment bay, and those that come later stand no chance in either part.
  const seen=new Set<string>(),perShape=new Map<string,number>(),quota=Math.floor(R.beamWidth/4),long=(s:State)=>s.roles.includes('long');
  const protectedLong:State[]=[],others:State[]=[];let longAhead=expanded.filter(long).length;
  for(const s of expanded){
   if((protectedLong.length>=quota||!longAhead)&&protectedLong.length+others.length>=R.beamWidth)break;
   if(long(s))longAhead--;
   // States that differ in how much of a shelf possession they already hold are different designs: their
   // first shelves score low on their own, so they get a diversity slot of their own and are not crowded out.
   const shelfProgress=SHELF_POSSESSIONS.filter(p=>c.demand[p.key]>0).map(p=>Math.ceil(3*Math.min(1,s.capacity[p.key]/c.demand[p.key])));
   const shape=JSON.stringify([s.sections.map(b=>b.width),s.roles,shelfProgress]),count=perShape.get(shape)??0;
   // The same design has the same shape (what its shelves hold is its fittings' together), so past the quota neither is new.
   if(count>=R.conceptBeamQuota)continue;
   const key=keyOf(s)+JSON.stringify([s.spaces,s.roles]);if(seen.has(key))continue;seen.add(key);
   perShape.set(shape,count+1);
   (long(s)&&protectedLong.length<quota?protectedLong:others).push(s);
  }
  beam=[...protectedLong,...others.slice(0,R.beamWidth-protectedLong.length)];
 }
 finished.push(...beam);
 const plans:SelectionProposal[]=[];
 for(const [index,source] of finished.entries()){
  const state={...source,sections:source.sections.map(s=>({...s,items:s.items.map(it=>({...it}))})),dividers:structuredClone(source.dividers)};
  if(!state.parts&&CATEGORIES.some(k=>c.demand[k]))continue;
  const recovered=recoverStorageSpace(studioCtx,state.sections,state.dividers,cfg, strategy,state.roles,compact);
  state.dividers=recovered.dividers;
  state.sections=finishStorageCompartments(finalizeSelection(recovered.sections,state.dividers,cfg),state.dividers,cfg);
  const envelope=completeStorageEnvelope(state.sections,state.dividers,cfg);
  state.sections=envelope.sections;state.dividers=envelope.dividers;
  if(!state.sections.every(s=>s.items.every(it=>plannerTakes(studioCtx,cfg, it.k))))continue;
  const open=hasUnassignedCompartment(state.sections,state.dividers,cfg)?(headroom?headroomOnly(state.sections,state.dividers,cfg):null):[];
  if(!open)continue;
  if(!state.sections.every((s,i)=>conceptAllows(s.items,state.roles[i])))continue;
  if(strategy&&(!strategy.gate(state.sections)||!strategy.accept(state.sections.flatMap(s=>s.items),cfg)))continue;
  const sections=state.sections.map(s=>({...s,items:[...s.items].sort((a,b)=>(a.y??0)-(b.y??0)||(a.x??0)-(b.x??0)),role:[...new Set(s.items.map(purposeName))].join(' + ')||'Available space'}));
  const unassigned=unassignedSpaceWarnings(sections,state.dividers,cfg);
  for(const strip of open)unassigned.push(`Section ${strip.bay+1} keeps ${(strip.h/10).toFixed(1)} cm open above its top fitting: too thin for any fitting, and the fitting below is already at its limit.`);
  if(!fixed&&cfg.upper!=='none'&&upperShelfHeight(cfg)===undefined)unassigned.push('A shared upper storage band cannot fit the measured boxes above daily reach while preserving required garment clearance. Upper storage is fitted only where those constraints allow it.');
  // Report any geometry that cannot form a useful bounded compartment.
  const evaluation=scoreLayout(sections,cfg,state.dividers);if(!evaluation.metrics.valid)continue;
  if(strategy&&!Object.values(evaluation.breakdown.criteria).every(v=>v>=strategy.floor))continue;
  const title=evaluation.complete?'Complete storage plan':'Partial storage plan';
  const shortfalls=evaluation.metrics.shortfalls.map(s=>`${Math.ceil(s.missing)} ${PURPOSE[s.key as keyof typeof PURPOSE]} lack storage${s.key==='short'||s.key==='long'?' (about '+Math.ceil(s.missing*physical.geo.spacing(s.key))+' cm of rail)':''}`).join('; ');
  const summary=evaluation.complete?'Holds your inventory including the saved spare allowance.':`Partial: ${shortfalls}.`;
  plans.push({...evaluation,conceptRoles:state.roles,id:'candidate-'+index,title,summary,sections,dividers:state.dividers,cost:evaluation.metrics.cost,coverage:evaluation.metrics.coverage,
   structureKey:structureKey(sections,state.dividers),reasons:[summary,...evaluation.placements.map(p=>p.reason)],warnings:[...evaluation.metrics.warnings,...unassigned]});
 }
 const ranked=strategy?.hero?[...plans].sort((a,b)=>Number(b.complete)-Number(a.complete)||
  heroMetrics(b,cfg)[strategy.hero!]-heroMetrics(a,cfg)[strategy.hero!]||Object.entries(b.breakdown.criteria).reduce((n,[k,v])=>n+v*strategy.weights[k as keyof typeof strategy.weights],0)-Object.entries(a.breakdown.criteria).reduce((n,[k,v])=>n+v*strategy.weights[k as keyof typeof strategy.weights],0)||b.score-a.score||a.id.localeCompare(b.id)):rankStoragePlans(plans),unique=new Set<string>();
 return ranked.filter(p=>{if(unique.has(p.structureKey))return false;unique.add(p.structureKey);return true;}).slice(0,limit).map((p,i)=>({...p,score:scoreLayout(p.sections,cfg,p.dividers).score,id:'layout-'+(i+1),title:(i===0?'Best overall':'Alternative '+(i+1))+(p.complete?'':' · partial')}));
}
