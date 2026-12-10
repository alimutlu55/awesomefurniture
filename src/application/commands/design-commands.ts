import { createDividerCommands } from './divider-commands';
import { createDividerAlign } from './divider-align';
import { createSizingCommands } from './sizing-commands';
import { createItemCommands } from './item-commands';
import { createLayoutCommands } from './layout-commands';
import { createAppearanceCommands } from './appearance-commands';
import { createFrontCommands } from './front-commands';
import { createSlidingCommands } from './sliding-commands';
import { createBaySplitCommands } from './bay-split-commands';
import { createCommandWorkflow } from './command-workflow';
import { createKitchenFitCommands } from './kitchen-fit-commands';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import type { EditorState } from '../projects/editor-scene';
import type { CommandEffects } from './command-effects';
import { isRegularShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { MODS } from '../../domain/wardrobe/catalog.js';
import { plinthOf, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { furnitureModule } from '../../domain/furniture/furniture';
import type { ItemKind } from '../../domain/wardrobe/wardrobe';
import type { FittingKind } from '../../domain/wardrobe/fittings';
import { AUTO_ALIGN_CM } from '../../domain/geometry/alignment';
/** What a business offers that the commands read (B23). Absent: everything is offered. */
export interface DesignCommandOptions {
    /** The fitting kinds Auto design may place, and a fitting may be added as (`FurnitureOffer.fittingLimit`). */
    readonly fittings?: readonly FittingKind[] | undefined;
}
/** Compatibility facade: compose independent command families around one workflow. */
export function createDesignCommands(getDesign: () => EditorState, supplied: CommandEffects = {}, options: DesignCommandOptions = {}) {
    const { effects, run } = createCommandWorkflow(getDesign, supplied);
    const rules = createWardrobeGeometry(getDesign, effects.getBudget, { fittings: options.fittings });
    const dividers = createDividerCommands({ getDesign, effects, rules, run });
    const dividerAlign = createDividerAlign({ getDesign, rules, moveDividerTo: dividers.moveDividerTo });
    const setDividerClearance: typeof dividers.setDividerClearance = (index, side, value) => {
        if (!Number.isFinite(value) || value < 0 || side !== 'before' && side !== 'after') return false;
        const moved = dividers.setDividerClearance(index, side, value), d = getDesign().dividers?.[index];
        if (!d) return moved;
        const raw = d.orientation === 'horizontal' ? d.y : d.x;
        const aligned = raw === undefined ? null : dividerAlign.alignDividerTo(index, raw, { tolerance: AUTO_ALIGN_CM });
        return !!(moved || aligned?.moved);
    };
    const sizing = createSizingCommands({ getDesign, effects, rules });
    const sliding = createSlidingCommands({ getDesign, run, effects });
    // A fitting added, moved or resized behind sliding doors: say if the doors now stand in front of a drawer.
    const items = createItemCommands({ getDesign, effects, rules, run: fn => sliding.watching(() => run(fn)), callbacks: { addShelfBoard: dividers.addShelfBoard } });
    const layouts = createLayoutCommands({ getDesign, effects, rules });
    const appearance = createAppearanceCommands({ getDesign, effects, run });
    const fronts = createFrontCommands({ getDesign, widths: () => rules.widths(), run, report: message => effects.report(message) });
    const baySplit = createBaySplitCommands({ getDesign, effects });
    const kitchenFit = createKitchenFitCommands({ getDesign, rules, report: effects.report });
    const shaped = () => !isRegularShape(getDesign().shape);
    /** Outer height a bay planner should assume: the lowest clear point across the bay. */
    const bayHeight = (i: number) => Math.floor(rules.ceilingIn(i, 0, rules.widths()[i]!) + plinthOf(getDesign()) + 2 * wardrobePanelThickness(getDesign()));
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
    /** Whether the business offers a fitting (B23). Free space is never refused: it is not a choice. */
    const offered = (k: ItemKind) => k === 'void' || !options.fittings || (options.fittings as readonly string[]).includes(k);
    /** A fitting goes only in the furniture it belongs to (no rail in a kitchen cabinet, no sink in a wardrobe), and only
     * when the business offers it; a fitting keeps its own kind (`current`), offered or not, so a saved design edits. */
    const refused = (k: ItemKind, current?: string) => {
        const module = furnitureModule(getDesign());
        if (!module.allows(k, getDesign())) {
            effects.report(MODS[k].n + ' does not go in a ' + (getDesign().unit ? getDesign().unit + ' ' : '') + module.noun);
            return true;
        }
        return notOffered(k, current);
    };
    const notOffered = (k: ItemKind, current?: string) => {
        if (k === current || offered(k)) return false;
        effects.report(MODS[k].n + ' is not offered here');
        return true;
    };
    /** A kitchen unit's whole front (a dishwasher in a base unit) goes only into an empty unit. */
    const blocked = (k: ItemKind) => {
        const problem = kitchenFit.addProblem(k);
        if (problem) effects.report(problem);
        return !!problem;
    };
    const addMod: typeof items.addMod = k => {
        if (refused(k) || blocked(k)) return;
        const i = getDesign().sel, before = (getDesign().secs[i] ?? []).map(it => JSON.stringify(it));
        items.addMod(k);
        if (kitchenFit.underWorktop(i, before)) effects.changed(true);
    };
    /** After a new size, a kitchen unit's fronts that closed it grow with it (`grownBy`: how much taller it is). */
    const refitAfterSize = (grownBy = 0) => {
        sizing.refitAfterSize();
        for (let i = 0; i < getDesign().n; i++) kitchenFit.closeGaps(i, grownBy);
    };
    const editItem: typeof items.editItem = (i, j, edit) => edit.kind && refused(edit.kind, getDesign().secs[i]?.[j]?.k) ? false : items.editItem(i, j, edit);
    /** A possession's shelf is a shelf. */
    const addPossessionShelf: typeof items.addPossessionShelf = key => { if (!notOffered('shelf')) items.addPossessionShelf(key); };
    /** Only furniture that Auto design plans can have a bay filled for it. */
    const planned = () => {
        if (furnitureModule(getDesign()).autoDesign) return true;
        effects.report('Auto design plans wardrobes. Add drawers, doors and appliances to a cabinet with Add item.');
        return false;
    };
    // Section changes validate detached geometry before committing; a shape refit
    // afterward could compact or remove the very fittings the command preserves.
    const changeSections: typeof layouts.changeSections = delta => layouts.changeSections(delta);
    return { run, ...dividers, ...dividerAlign, setDividerClearance, ...sizing, ...items, addMod, editItem, addPossessionShelf,
        ...layouts, applyProposal, autofill, changeSections, ...appearance, ...fronts, ...sliding, ...baySplit, refitAfterSize, limitWidth: kitchenFit.limitWidth };
}
