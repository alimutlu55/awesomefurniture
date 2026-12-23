import type { PieceDesignCommands, PieceWorkbench } from '../../../furniture/application/commands/piece-design-commands';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { plinthOf, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { topThickness } from '../../../furniture/domain/wardrobe/top-values';
import { isRegularShape } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { createLayoutCommands } from './layout-commands';

/** What the planner adds to a piece's commands: Auto design's ideas put in, a bay filled, and a section more or less. */
export function createPlannerCommands({ studioCtx, getDesign, chosen, choose, effects, rules, options: { limits }, materials, keepFronts }: PieceWorkbench, { fitToShape }: Pick<PieceDesignCommands, 'fitToShape'>) {
    const layouts = createLayoutCommands({ studioCtx, getDesign, chosen, choose, effects, rules, limits, materials, keepFronts });
    const shaped = () => !isRegularShape(getDesign().shape);
    /** Outer height a bay planner should assume: the lowest clear point across the bay. */
    const bayHeight = (i: number) => Math.floor(rules.ceilingIn(i, 0, rules.widths()[i]!) + plinthOf(getDesign()) + (wardrobePanelThickness(studioCtx, getDesign()) + topThickness(studioCtx, getDesign())));
    /** Only furniture that Auto design plans can have a bay filled for it. */
    const planned = () => {
        if (furnitureTraits(getDesign()).autoDesign) return true;
        effects.report('Select a cabinet, then choose Add fitting.');
        return false;
    };
    /** Auto design plans under the wardrobe's top (see planner/bay-ceilings.ts) and keeps bays that
     * steps are anchored to, so the chosen idea is applied as it is. The fit is a safety net: it says
     * so if anything still had to change. */
    const applyProposal: typeof layouts.applyProposal = (p, selected) => {
        if (!planned()) return;
        layouts.applyProposal(p, selected);
        if (shaped()) fitToShape();
    };
    const autofill: typeof layouts.autofill = i => {
        if (!planned()) return;
        if (!shaped()) return layouts.autofill(i);
        layouts.autofill(i, bayHeight(i));
        fitToShape();
    };
    // Section changes validate detached geometry before committing; a shape refit
    // afterward could compact or remove the very fittings the command preserves.
    return { applyProposal, autofill, changeSections: layouts.changeSections };
}
