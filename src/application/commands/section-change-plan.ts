import type { EditorState } from '../projects/editor-scene';
import type { EditorDivider,EditorItem } from '../../domain/wardrobe/editor-design';
import type { PlannerConfig,PlannerProposal,PlannerSection } from '../../domain/planner/wardrobe-planner';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { scoreLayout } from '../../domain/planner/layout-score';
import { sectionWidths } from '../../domain/wardrobe/shape/wardrobe-shape';
import { shareMillimetres, toMm } from '../../domain/geometry/millimetres';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

export interface SectionChangePlan {
 count:number;selected:number;widths:number[];proposal:PlannerProposal|null;
}
function proposalFor(sections:PlannerSection[],dividers:EditorDivider[],cfg:PlannerConfig):PlannerProposal|null {
 const evaluation=scoreLayout(sections,cfg,dividers);
 if(!evaluation.metrics.valid)return null;
 return {...evaluation,id:'section-change',title:'Section layout',summary:'',sections,dividers,cost:evaluation.metrics.cost,
  coverage:evaluation.metrics.coverage,reasons:[],warnings:evaluation.metrics.warnings};
}
/** A bay's change planned under the studio's items. */
export function createSectionChangePlan({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSectionChangePlan');
  /** Detached split/merge proposal. No checkpoints, discarded fittings or live writes. */
  function planSectionChange(state:EditorState,delta:number, cfg:PlannerConfig):SectionChangePlan|null {
   if(delta!==1&&delta!==-1)return null;
   const count=state.n+delta;
   if(count<1||count>6)return null;
   // Bays are whole millimetres (sectionWidths); a split or merge keeps them whole.
   const stock=wardrobePanelThickness(studioCtx, state),widths=sectionWidths(studioCtx, state),selected=Math.max(0,Math.min(state.sel,state.n-1));
   const sections:PlannerSection[]=widths.map((width,i)=>({width,items:state.secs[i]!.map((it,j)=>{
    const p=WardrobePlanner.layoutSection(state.secs[i]!,width)[j]!;
    return {...structuredClone(it),x:p.x0,y:p.y0,w:p.w};
   })}));
   let boards=structuredClone(state.dividers),blocked=false;
   let target=selected;
   if(delta>0){
    const original=sections[selected]!,inner=toMm(original.width-stock),left=Math.floor(inner/2)/10,right=(inner-Math.floor(inner/2))/10;
    if(left<25-.01||right<25-.01){
     const equal=shareMillimetres(toMm(state.w-(count+1)*stock),Array(count).fill(1)).map(mm=>mm/10);
     if(Math.min(...equal)<25-.01)return null;
     return {count,selected,widths:equal,proposal:null};
    }
    const halves:PlannerSection[]=[{width:left,items:[]},{width:right,items:[]}];
    for(const item of original.items){
     const half=(item.x??0)>=left+stock-.01?1:0,start=half?left+stock:0;
     const x=Math.max(0,(item.x??0)-start),w=Math.min(item.w!,halves[half]!.width-x);
     if(w<=0){blocked=true;continue;}
     halves[half]!.items.push({...item,x,w});
    }
    const transformed:EditorDivider[]=[];
    for(const board of boards){
     if(board.i!==selected){transformed.push({...board,i:board.i>selected?board.i+1:board.i});continue;}
     // Custom cuts need an explicit redesign rather than dropping or guessing their intent.
     blocked=true;
    }
    boards=transformed;sections.splice(selected,1,...halves);
   }else{
    target=selected<state.n-1?selected:selected-1;
    const a=sections[target]!,b=sections[target+1]!,width=toMm(a.width+b.width+stock)/10;
    const items:EditorItem[]=[];let y=0;
    for(const section of [a,b])for(const item of [...section.items].sort((x,z)=>(x.y??0)-(z.y??0))){
     const w=Math.abs(item.w!-section.width)<.03?width:item.w!;
     items.push({...item,x:0,y,w});y+=item.h;
    }
    blocked=boards.some(d=>d.i===target||d.i===target+1);
    boards=boards.filter(d=>d.i!==target&&d.i!==target+1).map(d=>({...d,i:d.i>target+1?d.i-1:d.i}));
    sections.splice(target,2,{width,items});
   }
   const config={...cfg,fixedSections:undefined,fixedDividers:undefined};
   return {count,selected:target,widths:sections.map(s=>s.width),proposal:blocked?null:proposalFor(sections,boards,config)};
  }
  return { planSectionChange };
}
