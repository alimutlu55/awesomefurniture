import { createKeepFronts } from './keep-fronts';
import { createDividerCommands } from './divider-commands';
import { createDividerAlign } from './divider-align';
import { createSizingCommands } from './sizing-commands';
import { createItemCommands } from './item-commands';
import { createLayoutCommands } from './layout-commands';
import { createAppearanceCommands } from './appearance-commands';
import { createFrontCommands } from './front-commands';
import { createSlidingCommands } from './sliding-commands';
import { createDrawerRunnerCommands } from './drawer-runner-commands';
import { createDrawerSizingCommands } from './drawer-sizing-commands';
import { createEqualDoorsCommands } from './equal-doors-commands';
import { createBaySplitCommands } from './bay-split-commands';
import { createBayFloorCommands } from './bay-floor-commands';
import { createComfortCommands } from './comfort-commands';
import { createCableHoleCommands } from './cable-hole-commands';
import { createOpeningBoardCommands } from './opening-boards';
import { createCommandWorkflow } from './command-workflow';
import { createKitchenFitCommands } from './kitchen-fit-commands';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import type { EditorState } from '../projects/editor-scene';
import type { CommandEffects } from './command-effects';
import type { ItemEdit } from './command-types';
import type { CollectionKey } from '../../domain/catalog/collections-section';
import { isRegularShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { MODS } from '../../domain/wardrobe/catalog.js';
import { plinthOf, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { topThickness } from '../../domain/wardrobe/top-values';
import { furnitureModule } from '../../domain/furniture/furniture';
import { fittingFit } from '../../domain/furniture/fitting-fit';
import type { ItemKind } from '../../domain/wardrobe/wardrobe';
import type { FittingKind } from '../../domain/wardrobe/fittings';
import { fittingOffered } from '../../domain/wardrobe/fitting-offer';
import { AUTO_ALIGN_CM } from '../../domain/geometry/alignment';
import { offeredItem, type ItemOffer } from '../../domain/catalog/offered-item';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import type { StudioContext } from '../../domain/catalog/studio-context';
/** What a business offers that the commands read (B23, B68). */
export interface DesignCommandOptions {
    /** The fitting kinds Auto design may place, and a fitting may be added as (`FurnitureOffer.fittingLimit`): always
     * given (B78). A business that offers every fitting passes `undefined` through its offer's `fittingLimit`, never by
     * leaving the key out. */
    readonly fittings: readonly FittingKind[] | undefined;
    /** The items of the catalog the commands work for: every command that sets an item id (a decor, front style,
     * overlay, handle, handle or accessory finish) keeps to `offeredItem` over them. Required: never "absent: all". */
    readonly items: ItemOffer;
    /** What the business allows each setting to be on the piece (B69): the reveal keeps to it, and so does a material
     * choice or a new drawer that changes a stock thickness (B77). Required, as `items` is. */
    readonly limits: ParameterLimits;
}
/** Compatibility facade: compose independent command families around one workflow. */
export function createDesignCommands(studioCtx: StudioContext, getDesign: () => EditorState, supplied: CommandEffects, options: DesignCommandOptions) {
    const { items: offered, limits } = options;
    const { effects, run: step, batchChanges } = createCommandWorkflow(getDesign, supplied);
    const keepFronts = createKeepFronts({ studioCtx, getDesign });
    const run = (mutate: () => void) => step(() => keepFronts(mutate));
    /** The materials the business offers, for a drawer's stock (B78). */
    const materials = () => offered.offered('materials').map(entry => entry.item);
    const rules = createWardrobeGeometry(studioCtx, getDesign, effects.getBudget, { fittings: options.fittings });
    const dividers = createDividerCommands({ studioCtx, getDesign, effects, rules, run, keepFronts });
    const dividerAlign = createDividerAlign({ studioCtx, getDesign, rules, moveDividerTo: dividers.moveDividerTo });
    const setDividerClearance: typeof dividers.setDividerClearance = (index, side, value) => {
        if (!Number.isFinite(value) || value < 0 || side !== 'before' && side !== 'after') return false;
        const moved = dividers.setDividerClearance(index, side, value), d = getDesign().dividers?.[index];
        if (!d) return moved;
        const raw = d.orientation === 'horizontal' ? d.y : d.x;
        const aligned = raw === undefined ? null : dividerAlign.alignDividerTo(index, raw, { tolerance: AUTO_ALIGN_CM });
        return !!(moved || aligned?.moved);
    };
    /** Add item › Shelf: a loose board in the bay's open space, on every piece. */
    const addShelfBoard = (): boolean => {
        dividers.addShelfBoard();
        return true;
    };
    const sizing = createSizingCommands({ studioCtx, getDesign, effects, rules });
    const sliding = createSlidingCommands({ studioCtx, getDesign, run, effects, items: offered, moveSides: sizing.moveSides, sidesHeld: sizing.sidesHeld });
    // A fitting added, moved or resized behind sliding doors: say if the doors now stand in front of a drawer.
    const items = createItemCommands({ studioCtx, getDesign, effects, rules, run: fn => sliding.watching(() => run(fn)), callbacks: { addShelfBoard }, limits, materials });
    const comfort = createComfortCommands({ studioCtx, getDesign, effects, run: fn => sliding.watching(() => run(fn)) });
    const layouts = createLayoutCommands({ studioCtx, getDesign, effects, rules, limits, materials, keepFronts });
    const appearance = createAppearanceCommands({ studioCtx, getDesign, effects, run, items: offered, limits });
    const fronts = createFrontCommands({ studioCtx, getDesign, widths: () => rules.widths(), run, report: message => effects.report(message), items: offered, limits });
    const drawerSizing = createDrawerSizingCommands({ studioCtx, getDesign, run, effects });
    // Its rule hangs the doors itself: a set count may change with the bays (equal-doors.ts), so theirs are not put back.
    const equalDoors = createEqualDoorsCommands({ studioCtx, getDesign, run: step, effects });
    const drawerRunner = createDrawerRunnerCommands({ studioCtx, getDesign, run, effects });
    const baySplit = createBaySplitCommands({ studioCtx, getDesign, effects });
    const bayFloor = createBayFloorCommands({ studioCtx, getDesign, effects }), cableHole = createCableHoleCommands({ studioCtx, getDesign, effects });
    const openingBoards = createOpeningBoardCommands({ studioCtx, getDesign, effects });
    const kitchenFit = createKitchenFitCommands({ studioCtx, getDesign, rules, report: effects.report });
    const shaped = () => !isRegularShape(getDesign().shape);
    /** Outer height a bay planner should assume: the lowest clear point across the bay. */
    const bayHeight = (i: number) => Math.floor(rules.ceilingIn(i, 0, rules.widths()[i]!) + plinthOf(getDesign()) + (wardrobePanelThickness(studioCtx, getDesign()) + topThickness(studioCtx, getDesign())));
    /** Auto design plans under the wardrobe's top (see planner/bay-ceilings.ts) and keeps bays that
     * steps are anchored to, so the chosen idea is applied as it is. The fit is a safety net: it says
     * so if anything still had to change. */
    const applyProposal: typeof layouts.applyProposal = (p, selected) => {
        if (!planned()) return;
        layouts.applyProposal(p, selected);
        if (shaped()) sizing.fitToShape();
    };
    const autofill: typeof layouts.autofill = i => {
        if (!planned()) return;
        if (!shaped()) return layouts.autofill(i);
        layouts.autofill(i, bayHeight(i));
        sizing.fitToShape();
    };
    /** A fitting goes in only where it fits (fitting-fit.ts, D4: a sink needs a worktop over it, an oven its depth), and
     * only when the business offers it; a fitting keeps its own kind (`current`), offered or not, so a saved design edits. */
    const refused = (k: ItemKind, current?: string) => {
        const fit = k === current ? { ok: true as const } : fittingFit(studioCtx, getDesign(), k, getDesign().sel);
        if (fit.ok === false) {
            effects.report(MODS[k].n + ': ' + fit.reason);
            return true;
        }
        return notOffered(k, current);
    };
    const notOffered = (k: ItemKind, current?: string) => {
        if (k === current || fittingOffered(options.fittings, k)) return false;
        effects.report(MODS[k].n + ' is not offered here');
        return true;
    };
    /** A kitchen unit's whole front (a dishwasher in a base unit) goes only into an empty unit. */
    const blocked = (k: ItemKind) => {
        const problem = kitchenFit.addProblem(k);
        if (problem) effects.report(problem);
        return !!problem;
    };
    const addMod: typeof items.addMod = k => batchChanges(() => {
        if (refused(k)) return;
        const i = getDesign().sel, before = (getDesign().secs[i] ?? []).map(it => JSON.stringify(it));
        if (blocked(k)) return;
        items.addMod(k);
        if (kitchenFit.underWorktop(i, before)) effects.changed(true);
    });
    /** After a new size, a kitchen unit's fronts that closed it grow with it (`grownBy`: how much taller it is). */
    const refitAfterSize = (grownBy = 0, was?: readonly number[]) => {
        const tight = sizing.refitAfterSize(was);
        for (let i = 0; i < getDesign().n; i++) kitchenFit.closeGaps(i, grownBy);
        return tight;
    };
    /** A fitting's own decor, front style and handle keep to what the business offers (B68); clearing one never is refused. */
    const itemRefused = (collection: CollectionKey, id: string | null | undefined) => {
        if (!id) return false;
        const offer = offeredItem(offered, collection, id);
        if (offer.ok === false) effects.report(offer.message);
        return !offer.ok;
    };
    const looksRefused = (edit: ItemEdit) => itemRefused('materials', edit.decor) || itemRefused('front-styles', edit.style)
        || itemRefused('handles', edit.handle?.kind) || itemRefused('handle-finishes', edit.handle?.finish);
    const editItem: typeof items.editItem = (i, j, edit) => edit.kind && refused(edit.kind, getDesign().secs[i]?.[j]?.k) || looksRefused(edit)
        ? false : items.editItem(i, j, edit);
    /** A possession's shelf is a shelf. */
    const addPossessionShelf: typeof items.addPossessionShelf = key => { if (!notOffered('shelf')) items.addPossessionShelf(key); };
    /** Only furniture that Auto design plans can have a bay filled for it. */
    const planned = () => {
        if (furnitureModule(getDesign()).autoDesign) return true;
        effects.report('Select a cabinet, then choose Add fitting.');
        return false;
    };
    // Section changes validate detached geometry before committing; a shape refit
    // afterward could compact or remove the very fittings the command preserves.
    const changeSections: typeof layouts.changeSections = delta => layouts.changeSections(delta);
    return { run, ...dividers, addShelfBoard, ...dividerAlign, setDividerClearance, ...sizing, ...items, addMod, editItem, addPossessionShelf,
        ...layouts, applyProposal, autofill, changeSections, ...appearance, ...fronts, ...sliding, ...drawerSizing, ...equalDoors, ...drawerRunner,
        ...baySplit, ...openingBoards, ...bayFloor, ...cableHole, ...comfort, refitAfterSize, limitWidth: kitchenFit.limitWidth };
}
