import { createBoardFinishes } from './board-finish-command';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { createSectionChangePlan, sectionChangeKey } from './section-change-plan';
import type { SectionChangePlan } from './section-change-plan';
import type { PlannerProposal } from '../../domain/planner/wardrobe-planner';
import { selectStorageLayouts,scoreLayout } from '../../domain/planner/selection-planner';
import { buildDemand } from '../../domain/planner/selection-config';
import { withStrongShelves } from '../../domain/engine/physics/thicker-shelves';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { carriedCableHoles, setCableHoles } from '../../domain/wardrobe/cable-hole';
import { hangOnBays, type BayChange } from '../../domain/wardrobe/bay-fronts';
import { openFloorsJoined, openFloorsOf, openFloorsSplit, setOpenFloors } from '../../domain/wardrobe/open-floor';
import { withFloorsSettled } from '../../domain/wardrobe/open-floor-rules';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import type { StudioContext } from '../../domain/catalog/studio-context';
type Ports = {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    getDesign(): import('../projects/editor-scene').EditorState;
    effects: Pick<Required<import('./command-effects').CommandEffects>, 'report' | 'checkpoint' | 'closeInspector' | 'changed' | 'requestUndo'>;
    rules: Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'plannerConfig' | 'currentLayout' | 'widths' | 'maxN'>;
    /** What the business allows each setting to be: drawers a layout brings keep to its drawer box thickness (B77). */
    limits: Pick<ParameterLimits, 'refusal'>;
    /** The materials the business offers: a drawer's stock is chosen among them (B78). */
    materials(): readonly import('../../domain/materials/decor-types').BoardDecorSKU[];
    /** Makes a change of boards, the doors staying as they are. */
    keepFronts(fn: () => void): void;
};
export function createLayoutCommands({ getDesign, effects, rules, limits, materials, keepFronts, studioCtx }: Ports) {
    /** Plan one bay. `height` overrides the outer height for bays under a lower top. */
    const { planSectionChange } = createSectionChangePlan({ studioCtx });
    const { resolveDrawerStockForItems } = createBoardFinishes({ studioCtx });
    /** After Auto design: a bay open to the floor (`was` of them) keeps that where the piece kept its bays and nothing
     * planned there needs the board; it gets its floor board back where it does, and that is said. */
    function settleFloors(was: number, sameBays = true) {
        if (!was) return;
        const openFloors = sameBays ? withFloorsSettled(studioCtx, getDesign()).openFloors : undefined;
        setOpenFloors(getDesign(), openFloors);
        if ((openFloors?.length ?? 0) < was) effects.report('The section open to the floor has its floor board back: the new layout stands on it.');
    }
    /** The cable holes once the piece's sections are `widths` wide: each goes with the section now where it stood. */
    const cablesAt = (widths: readonly number[]) => carriedCableHoles(getDesign(), rules.widths(), widths, wardrobePanelThickness(studioCtx, getDesign()));
    /** The bays open to the floor once a section is split (`delta` 1) or joined with its neighbour. */
    function floorsAfter(delta: number, at: number) {
        const state = getDesign(), was = openFloorsOf(state);
        return { openFloors: delta > 0 ? openFloorsSplit(state, at) : openFloorsJoined(state, at), given: delta < 0 && was.has(at) !== was.has(at + 1) };
    }
    /** The doors once a section is split (`delta` 1) or joined with its neighbour. */
    const bayChange = (delta: number, at: number): BayChange => delta > 0 ? { split: at } : { joined: at };
    const FLOOR_GIVEN = 'The joined section has a floor board: only one of the two was open to the floor.';
    function autofill(i: number, height?: number) {
        const config = { ...rules.plannerConfig(), ...(height === undefined ? {} : { h: height }) }, other = rules.currentLayout();
        other.sections = other.sections.filter((_, j) => j !== i);
        const existing = WardrobePlanner.analyze(other, config), demand = buildDemand(config);
        const pinned = getDesign().proposal === null ? getDesign().secs[i]!.filter(it => it.x !== undefined || it.y !== undefined) : [];
        const boards = getDesign().dividers.filter(d => d.i === i).map(d => ({ ...d, i: 0 }));
        const scoped = { ...config, w: rules.widths()[i]! + 3.6, growth: 0,
            needs: Object.fromEntries(Object.entries(demand).map(([k, n]) => [k, Math.max(0, n - existing.capacities[k]!)])),
            fixedSections: [{ width: rules.widths()[i]!, items: pinned }], fixedDividers: boards };
        const proposal = selectStorageLayouts(studioCtx, scoped)[0];
        if (!proposal) { effects.report('This bay cannot fit the current storage requirements'); return; }
        const drawerStock = resolveDrawerStockForItems(getDesign(), proposal.sections[0]!.items, limits, materials());
        if (drawerStock.ok === false) { if (drawerStock.message) effects.report(drawerStock.message); return; }
        if (drawerStock.state !== getDesign()) Object.assign(getDesign(), { materials: drawerStock.state.materials, construction: drawerStock.state.construction });
        keepFronts(() => {
            getDesign().secs[i] = structuredClone(proposal.sections[0]!.items);
            getDesign().dividers = getDesign().dividers.filter(d => d.i !== i).concat(proposal.dividers.map(d => ({ ...d, i })));
            Object.assign(getDesign(), withStrongShelves(studioCtx, getDesign(), i));
        });
        getDesign().space = null;
        getDesign().proposal = null;
        getDesign().profile.engaged = true;
        settleFloors(openFloorsOf(getDesign()).size);
    }
    function applyProposal(p: PlannerProposal,selected=0) {
        const drawerStock = resolveDrawerStockForItems(getDesign(), p.sections.flatMap(s => s.items), limits, materials());
        if (drawerStock.ok === false) { if (drawerStock.message) effects.report(drawerStock.message); return; }
        effects.checkpoint();
        if (drawerStock.state !== getDesign()) Object.assign(getDesign(), { materials: drawerStock.state.materials, construction: drawerStock.state.construction });
        // An idea planned for the wardrobe's own bays keeps their exact weights, so steps anchored to
        // bay boundaries do not shift by floating-point noise.
        const current = rules.widths(), sameBays = p.sections.length === getDesign().n && p.sections.every((s, i) => Math.abs(s.width - current[i]!) < .01);
        const opened = openFloorsOf(getDesign()).size, cables = cablesAt(p.sections.map(s => s.width)), before = structuredClone(getDesign());
        keepFronts(() => {
            getDesign().n = p.sections.length;
            setCableHoles(getDesign(), cables);
            if (!sameBays) getDesign().wt = p.sections.map(s => s.width).concat([100, 100, 100, 100, 100, 100]).slice(0, 6);
            getDesign().secs = p.sections.map(s => structuredClone(s.items)).concat([[], [], [], [], [], []]).slice(0, 6);
            getDesign().dividers = structuredClone(p.dividers ?? []);
            // The plan is drawn in the piece's own boards: a bay whose things bend them gets thicker ones, as a workshop gives it.
            Object.assign(getDesign(), withStrongShelves(studioCtx, getDesign()));
        });
        hangOnBays(studioCtx, before, getDesign(), 'anew');
        getDesign().sel = selected;
        getDesign().item = -1;
        getDesign().divider = -1;
        getDesign().space = null;
        getDesign().proposal = { title: p.title, summary: p.summary };
        getDesign().profile.engaged = true;
        settleFloors(opened, sameBays);
        effects.closeInspector();
        effects.changed();
    }
    function prepareSectionChange(delta:number) {
        return planSectionChange(getDesign(),delta, rules.plannerConfig());
    }
    function applySectionChange(plan:SectionChangePlan) {
        if(plan.sourceKey!==sectionChangeKey(getDesign())||!plan.proposal){effects.report('Layout changed. Try the section change again.');return false;}
        const checked=planSectionChange(getDesign(),plan.count-getDesign().n, rules.plannerConfig());
        if(!checked)return false;
        // Revalidate detached geometry before committing a single history entry.
        const p=plan.proposal;
        const width=p.sections.reduce((n,s)=>n+s.width,0)+(p.sections.length+1)*wardrobePanelThickness(studioCtx, getDesign());
        const valid=scoreLayout(p.sections,rules.plannerConfig(),p.dividers??[]).metrics.valid;
        if(!valid||p.sections.length!==plan.count||Math.abs(width-getDesign().w)>.03)return false;
        const floors = floorsAfter(plan.count-getDesign().n, plan.selected);
        const candidate = { ...structuredClone(getDesign()), n: p.sections.length,
            wt: p.sections.map(s=>s.width).concat(Array(6).fill(100)).slice(0,6),
            secs: p.sections.map(s=>structuredClone(s.items)).concat([[],[],[],[],[],[]]).slice(0,6),
            dividers: structuredClone(p.dividers??[]), sel: plan.selected, item: -1, divider: -1, space: null, proposal: null };
        setOpenFloors(candidate, floors.openFloors);
        const cables = cablesAt(p.sections.map(s=>s.width));
        setCableHoles(candidate, cables);
        hangOnBays(studioCtx, getDesign(), candidate, bayChange(plan.count-getDesign().n, plan.selected));
        const geometry = createWardrobeGeometry(studioCtx, ()=>candidate);
        if(!candidate.secs.slice(0,candidate.n).every((_,i)=>geometry.sectionLayoutValid(i)) ||
            !candidate.dividers.every((d,i)=>geometry.dividerValid(d,i)))return false;
        effects.checkpoint();
        Object.assign(getDesign(),candidate);
        setOpenFloors(getDesign(), floors.openFloors);
        setCableHoles(getDesign(), cables);
        if(floors.given)effects.report(FLOOR_GIVEN);
        effects.changed();
        return true;
    }
    function changeSections(delta:number) {
        if(delta!==1&&delta!==-1)return;
        if(getDesign().secs.some(items=>items.length)||getDesign().dividers.length){
            const plan=prepareSectionChange(delta);
            if(!plan){effects.report('No room for this section count');return;}
            if(!plan.proposal){effects.report('This section change cannot preserve your fittings. Move or resize them first.');return;}
            if(!applySectionChange(plan)) effects.report('This section change cannot preserve your fittings under the wardrobe top. Move or resize them first.');
            return;
        }
        const n=getDesign().n+delta;
        if(n<1||n>rules.maxN()){effects.report('Not enough room for this section count');return;}
        const at=delta>0||getDesign().sel<getDesign().n-1?getDesign().sel:getDesign().sel-1, floors=floorsAfter(delta,at);
        effects.checkpoint();
        const before=structuredClone(getDesign()), widths=rules.widths();
        getDesign().n=n;
        setOpenFloors(getDesign(), floors.openFloors);
        if(floors.given)effects.report(FLOOR_GIVEN);
        getDesign().wt=Array(6).fill(100);
        setCableHoles(getDesign(), carriedCableHoles(before, widths, rules.widths(), wardrobePanelThickness(studioCtx, getDesign())));
        hangOnBays(studioCtx, before, getDesign(), bayChange(delta, at));
        getDesign().sel=Math.min(getDesign().sel,n-1);
        getDesign().item=-1;getDesign().divider=-1;getDesign().space=null;getDesign().proposal=null;
        effects.changed();
    }
    return { autofill, applyProposal, changeSections };
}
