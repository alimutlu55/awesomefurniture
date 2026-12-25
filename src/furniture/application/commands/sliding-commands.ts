import type { SlidingFronts } from '../../../design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { minHangingDepthOf } from '../../domain/wardrobe/interior-values';
import { depthForHangers, fittingDepthOf } from '../../domain/wardrobe/door-fit';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { panelHeights, slides, slidingDepth, slidingProblem, slidingSetup, slidingStart, type PanelLayout } from '../../domain/wardrobe/sliding-doors';
import { pulloutNotice, slidingAccess, slidingRemedies, type PulloutAccess, type SlidingRemedy } from '../../domain/geometry/wardrobe-rules/sliding-access';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import type { CommandEffects } from '../../../editing/application/commands/command-effects';
import { offeredItem, type ItemOffer } from '../../../catalogue/domain/offered-item';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

type Ports = {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    getDesign(): EditorDesign;
    run(fn: () => void): void;
    effects: Pick<Required<CommandEffects>, 'report' | 'changed' | 'checkpoint' | 'milestone'> & Pick<CommandEffects, 'resizeCabinet'>;
    /** What the business offers: a leaf or panel decor, a leaf build, a sliding system or a panel layout it does not offer
     * is refused (B68, B83). */
    items: ItemOffer;
    /** What reached its bay's side goes with it, each bay's width having been `was` (sizing-commands.ts). */
    moveSides(widths: readonly number[]): unknown;
    /** Whether the bays cannot be that wide for what is inside: said, and nothing changed. */
    sidesHeld(widths: readonly number[]): boolean;
};

/** The short words on a remedy's button. */
export const remedyButton = (r: SlidingRemedy) => r.kind === 'leaves' ? `Use ${r.leaves} leaves` : r.kind === 'raise' ? 'Raise it' : r.label.startsWith('Move the whole bay') ? 'Move bay' : 'Move partition';

/**
 * Sliding doors on a wardrobe or storage piece (furniture/domain/wardrobe/sliding-doors.ts): turned on and off, their leaves, tracks,
 * gear, frame and panels, and the one-tap changes that free a drawer the doors stand in front of
 * (geometry/wardrobe-rules/sliding-access.ts). Each change is one undo step; one that cannot be made says why.
 */
export function createSlidingCommands({ getDesign, run, effects, items, moveSides, sidesHeld, studioCtx }: Ports) {
    /** False, with the reason said, when the business does not offer the decor (offeredItem). */
    const offersDecor = (decorId: string) => {
        const offer = offeredItem(items, 'materials', decorId);
        if (offer.ok === false) effects.report(offer.message);
        return offer.ok;
    };
    /** The design as it would be with these sliding settings. */
    const next = (change: SlidingFronts | null): EditorDesign => {
        const d = getDesign();
        if (change === null) return { ...d, fronts: { ...d.fronts, sliding: undefined } };
        const sliding = { ...d.fronts?.sliding, ...change };
        // Three tracks carry three leaves: another count goes back to two tracks.
        if (sliding.tracks === 3 && change.leaves !== undefined && change.leaves !== 3) delete sliding.tracks;
        return { ...d, doors: d.doors === 'none' ? 'hinged' : d.doors, fronts: { ...d.fronts, sliding } };
    };
    const hangs = (d: EditorDesign) => d.secs.slice(0, d.n).some(items => items.some(it => hasTrait(it.k, 'hanging') && !it.front));
    /** After the doors start sliding: says what their tracks take from the depth and, if hangers no longer fit, offers to
     * deepen the piece. */
    function sayDepth() {
        const d = getDesign(), track = slidingDepth(studioCtx, d), left = fittingDepthOf(studioCtx, d).depth, need = minHangingDepthOf(d);
        if (hangs(d) && left < need - 1e-6) {
            const deep = depthForHangers(studioCtx, d);
            const resize = effects.resizeCabinet;
            effects.report(`Sliding doors on. Their tracks take ${Math.round(track * 10)} mm of depth, so hangers have ${Math.round(left * 10)} mm of the ${Math.round(need * 10)} they need.`,
                resize ? { label: `Make it ${deep} cm deep`, fn: () => { resize('d', deep); } } : undefined);
        } else effects.report(`Sliding doors on. Their tracks take ${Math.round(track * 10)} mm at the front; fittings stand behind them.`);
        warnBlocked(new Set());
    }
    /** False, with the reason said, when the business does not offer this id (offeredItem). */
    const offers = (collection: 'sliding-leaf-builds' | 'sliding-systems', id: string) => {
        const offer = offeredItem(items, collection, id);
        if (offer.ok === false) effects.report(offer.message);
        return offer.ok;
    };
    /** Turns sliding doors on with `change` (or changes them), or back to hinged doors over the openings (null). A piece
     * that does not slide yet starts on what the business offers (`slidingStart`). False, with the reason said, when the
     * piece cannot take them so, or the change chooses a leaf build or gear the business does not offer: a build or gear
     * the piece already has is kept, whatever the business offers now. */
    function setSlidingDoors(change: SlidingFronts | null): boolean {
        const d = getDesign(), was = slides(d), before = was ? slidingSetup(studioCtx, d) : undefined;
        let applied = change;
        if (change !== null && !was) {
            const start = slidingStart(items.offered('sliding-leaf-builds').map(e => e.id), items.offered('sliding-systems').map(e => e.item));
            if (!start) { effects.report('Sliding doors are not offered here.'); return false; }
            applied = { ...start, ...change };
        }
        const target = next(applied);
        if (applied !== null) {
            if (applied.build !== undefined && applied.build !== before?.build && !offers('sliding-leaf-builds', applied.build)) return false;
            const system = slidingSetup(studioCtx, target).system.key;
            if (system !== before?.system.key && !offers('sliding-systems', system)) return false;
            const problem = slidingProblem(studioCtx, target);
            if (problem) { effects.report(problem); return false; }
        }
        const blocked = blockedKeys();
        run(() => {
            const design = getDesign();
            design.doors = target.doors;
            design.fronts = target.fronts;
        });
        if (change !== null && !was) sayDepth();
        else if (change !== null) warnBlocked(blocked);
        return true;
    }
    /** A leaf's own decor (a mirror leaf), or back to the cabinet's front decor (null). */
    function setSlidingLeafDecor(index: number, decorId: string | null): boolean {
        if (!slides(getDesign())) return false;
        if (decorId && !offersDecor(decorId)) return false;
        const decors = { ...getDesign().fronts?.sliding?.decors };
        if (decorId) decors[String(index)] = decorId; else delete decors[String(index)];
        return setSlidingDoors({ decors });
    }
    /** An aluminium leaf split into panels as `layout` says (a `panel-layouts` item the business offers), its panels'
     * decors kept where they still are. `every` splits every leaf so. */
    function setSlidingPanels(index: number, layout: PanelLayout, every = false): boolean {
        const d = getDesign();
        if (!slides(d)) return false;
        const offer = offeredItem(items, 'panel-layouts', layout);
        if (offer.ok === false) { effects.report(offer.message); return false; }
        const setup = slidingSetup(studioCtx, d);
        if (setup.build !== 'aluminium') { effects.report('Only an aluminium frame is split into panels: choose Aluminium frame first.'); return false; }
        const at = panelHeights(studioCtx, d, offer.entry.item.shares), panels = { ...d.fronts?.sliding?.panels };
        for (const k of every ? Array.from({ length: setup.leaves }, (_, i) => i) : [index]) {
            const kept = panels[String(k)]?.decors?.slice(0, at.length + 1);
            if (at.length) panels[String(k)] = { at, ...(kept?.some(x => x) ? { decors: kept } : {}) };
            else delete panels[String(k)];
        }
        return setSlidingDoors({ panels });
    }
    /** One panel of an aluminium leaf in its own decor (a mirror band), or back to the leaf's (null). Panels from the bottom. */
    function setSlidingPanelDecor(index: number, panel: number, decorId: string | null): boolean {
        const d = getDesign(), split = d.fronts?.sliding?.panels?.[String(index)];
        if (!slides(d) || !split || panel > split.at.length) return false;
        if (decorId && !offersDecor(decorId)) return false;
        const decors = Array.from({ length: split.at.length + 1 }, (_, k) => split.decors?.[k] ?? null);
        decors[panel] = decorId;
        return setSlidingDoors({ panels: { ...d.fronts?.sliding?.panels, [String(index)]: { at: split.at, ...(decors.some(x => x) ? { decors } : {}) } } });
    }

    /** The pull-outs the doors now keep from opening (bay.item), so a change can say only what it newly closes off. */
    function blockedKeys(): Set<string> {
        const a = slidingAccess(studioCtx, getDesign());
        return new Set((a?.pullouts ?? []).filter(p => !p.opens).map(p => p.bay + '.' + p.item));
    }
    /** Says what a change closed off behind the sliding doors: the first pull-out that no longer opens all the way, how
     * much the doors stand in front of it, and its best remedy as a button. */
    function warnBlocked(before: Set<string>) {
        const a = slidingAccess(studioCtx, getDesign()), p = a?.pullouts.find(q => !q.opens && !before.has(q.bay + '.' + q.item));
        if (!p) return;
        const remedy = slidingRemedies(studioCtx, getDesign(), p)[0];
        effects.report(pulloutNotice(p) + (remedy ? ' ' + remedy.label + '?' : ''), remedy ? { label: remedyButton(remedy), fn: () => { applyRemedy(remedy); } } : undefined);
    }
    /** Runs `mutate` (a fitting added, moved or resized) and says if it closed off a pull-out behind the sliding doors. */
    function watching(mutate: () => void) {
        if (!slides(getDesign())) { mutate(); return; }
        const before = blockedKeys();
        mutate();
        warnBlocked(before);
    }

    /** The bays at these widths (cm, left to right), one undo step: a partition moved, or a bay along the front. */
    function setBayWidths(widths: readonly number[]): boolean {
        const d = getDesign();
        if (widths.length !== d.n || widths.some(w => !Number.isFinite(w) || w < 25)) return false;
        if (sidesHeld(widths)) return false;
        run(() => { moveSides(widths); });
        effects.milestone('cut');
        return true;
    }
    /** Fitting `item` of bay `bay` raised by `by` cm in its space, if it still fits there. */
    function raiseItem(bay: number, item: number, by: number): boolean {
        const d = getDesign(), it = d.secs[bay]?.[item];
        if (!it || !(by > 0)) return false;
        const geometry = createWardrobeGeometry(studioCtx, getDesign), pos = geometry.computeLayout(bay)[item];
        if (!pos) return false;
        const was = it.y;
        it.y = pos.relY0 + by;
        const fits = geometry.sectionLayoutValid(bay);
        if (was === undefined) delete it.y; else it.y = was;
        if (!fits) { effects.report('There is no room to raise it: make room above it first.'); return false; }
        run(() => { getDesign().secs[bay]![item]!.y = pos.relY0 + by; });
        return true;
    }
    /** Applies a remedy found for a pull-out (sliding-access.ts slidingRemedies). */
    function applyRemedy(r: SlidingRemedy): boolean {
        if (r.kind === 'bay-widths') return setBayWidths(r.widths);
        if (r.kind === 'leaves') return setSlidingDoors({ leaves: r.leaves, ...(r.leaves !== 3 ? { tracks: 2 } : {}) });
        return raiseItem(r.bay, r.item, r.by);
    }
    /** The piece made this deep (cm), so that sliding doors go on it, one undo step. The room has its say: a piece with no space
     * to grow stays as it is, and why is said. */
    const deepenForSliding = (depth: number): boolean => effects.resizeCabinet?.('d', depth) ?? false;
    /** What is reached behind the doors and what does not open (for the panel). */
    const access = () => slidingAccess(studioCtx, getDesign());
    const remedies = (p: PulloutAccess) => slidingRemedies(studioCtx, getDesign(), p);
    return { setSlidingDoors, setSlidingLeafDecor, setSlidingPanels, setSlidingPanelDecor, setBayWidths, raiseItem, applyRemedy, deepenForSliding, watching, slidingAccess: access, slidingRemedies: remedies };
}
