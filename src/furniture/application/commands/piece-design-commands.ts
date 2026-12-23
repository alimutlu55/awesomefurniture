import type { CollectionKey } from '../../../catalogue/domain/collection-items';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { createKeepFronts } from './keep-fronts';
import { createDividerCommands } from './divider-commands';
import { createDividerAlign } from './divider-align';
import { createSizingCommands } from './sizing-commands';
import { createItemCommands } from './item-commands';
import { createAppearanceCommands } from './appearance-commands';
import { createSlidingCommands } from './sliding-commands';
import { createDrawerSizingCommands } from './drawer-sizing-commands';
import { createEqualDoorsCommands } from './equal-doors-commands';
import { createBaySplitCommands } from './bay-split-commands';
import { createBayFloorCommands } from './bay-floor-commands';
import { createComfortCommands } from './comfort-commands';
import { chooseInside, type ChosenInside, type WorkedPiece } from '../../../editing/application/projects/editor-scene';
import { createCommandWorkflow } from '../../../editing/application/commands/command-workflow';
import { createKitchenFitCommands } from './kitchen-fit-commands';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import type { CommandEffects } from '../../../editing/application/commands/command-effects';
import type { ItemEdit } from './command-types';
import { MODS } from '../../domain/wardrobe/catalog.js';
import { fittingFit } from '../../domain/fitting-fit';
import type { ItemKind } from '../../../design/domain/wardrobe/wardrobe';
import type { FittingKind } from '../../../design/domain/wardrobe/fittings';
import { fittingOffered } from '../../domain/wardrobe/fitting-offer';
import { AUTO_ALIGN_CM } from '../../../basics/domain/geometry/alignment';
import { offeredItem, type ItemOffer } from '../../../catalogue/domain/offered-item';
import type { ParameterLimits } from '../../../catalogue/domain/parameter-limits-port';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** What a business offers that the commands read (B23, B68). */
export interface PieceCommandOptions {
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
/** What every family of a piece's commands works with, the ones of the modules above furniture too (its doors, the planner):
 * the one design, what an edit does around it, its geometry and what the business offers. */
export interface PieceWorkbench {
    readonly studioCtx: StudioContext;
    readonly getDesign: () => EditorDesign;
    /** What is chosen inside the piece: the commands that name no place work there. */
    readonly chosen: () => ChosenInside;
    readonly choose: (change: Partial<ChosenInside>) => void;
    readonly effects: ReturnType<typeof createCommandWorkflow>['effects'];
    readonly rules: ReturnType<typeof createWardrobeGeometry>;
    /** One undo step, after which the doors are put back over the openings they closed. */
    readonly run: (mutate: () => void) => void;
    /** One undo step that leaves the doors as the command hung them. */
    readonly step: (mutate: () => void) => void;
    /** Several commands published as one change. */
    readonly batchChanges: (mutate: () => void) => void;
    readonly keepFronts: ReturnType<typeof createKeepFronts>;
    readonly options: PieceCommandOptions;
    /** The materials the business offers, for a drawer's stock (B78). */
    readonly materials: () => readonly BoardDecorSKU[];
}
export function createPieceWorkbench(studioCtx: StudioContext, piece: () => WorkedPiece, supplied: CommandEffects, options: PieceCommandOptions): PieceWorkbench {
    const getDesign = () => piece().state;
    const { effects, run: step, batchChanges } = createCommandWorkflow(getDesign, supplied);
    const keepFronts = createKeepFronts({ studioCtx, getDesign });
    return { studioCtx, getDesign, chosen: () => piece().chosen, choose: change => { chooseInside(piece(), change); }, effects, step, batchChanges, keepFronts, options, run: mutate => step(() => keepFronts(mutate)),
        rules: createWardrobeGeometry(studioCtx, getDesign, effects.getBudget, { fittings: options.fittings }),
        materials: () => options.items.offered('materials').map(entry => entry.item) };
}
/** Every command a piece answers by itself: its size, boards, fittings and finish. */
export function createPieceDesignCommands({ studioCtx, getDesign, chosen, choose, effects, rules, run, step, batchChanges, keepFronts, options, materials }: PieceWorkbench) {
    const { items: offered, limits } = options;
    const dividers = createDividerCommands({ studioCtx, getDesign, chosen, choose, effects, rules, run, keepFronts });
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
    const items = createItemCommands({ studioCtx, getDesign, chosen, choose, effects, rules, run: fn => sliding.watching(() => run(fn)), callbacks: { addShelfBoard }, limits, materials });
    const comfort = createComfortCommands({ studioCtx, getDesign, effects, run: fn => sliding.watching(() => run(fn)) });
    const appearance = createAppearanceCommands({ studioCtx, getDesign, effects, run, items: offered, limits });
    const drawerSizing = createDrawerSizingCommands({ studioCtx, getDesign, run, effects });
    // Its rule hangs the doors itself: a set count may change with the bays (equal-doors.ts), so theirs are not put back.
    const equalDoors = createEqualDoorsCommands({ studioCtx, getDesign, run: step, effects });
    const baySplit = createBaySplitCommands({ studioCtx, getDesign, chosen, choose, effects });
    const bayFloor = createBayFloorCommands({ studioCtx, getDesign, effects });
    const kitchenFit = createKitchenFitCommands({ studioCtx, getDesign, chosen, choose, rules, report: effects.report });
    /** A fitting goes in only where it fits (fitting-fit.ts, D4: a sink needs a worktop over it, an oven its depth), and
     * only when the business offers it; a fitting keeps its own kind (`current`), offered or not, so a saved design edits. */
    const refused = (k: ItemKind, current?: string) => {
        const fit = k === current ? { ok: true as const } : fittingFit(studioCtx, getDesign(), k, chosen().bay);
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
        const i = chosen().bay, before = (getDesign().secs[i] ?? []).map(it => JSON.stringify(it));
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
    return { run, ...dividers, addShelfBoard, ...dividerAlign, setDividerClearance, ...sizing, ...items, addMod, editItem, addPossessionShelf,
        ...appearance, ...sliding, ...drawerSizing, ...equalDoors,
        ...baySplit, ...bayFloor, ...comfort, refitAfterSize, limitWidth: kitchenFit.limitWidth };
}
export type PieceDesignCommands = ReturnType<typeof createPieceDesignCommands>;
