import { FIN } from '../../wardrobe/catalog.js';
import { isRegularShape } from '../../wardrobe/shape/wardrobe-shape';
import { hasRoundedCorner } from '../../wardrobe/shape/piece-corners';
import { piecePreset, presetNeeds } from '../../furniture/piece-presets';
import { drawerTopOf } from '../../ergonomics/piece-users';
import { plannerCarcass } from '../../planner/planner-carcass';
/** @typedef {ReturnType<typeof import('./ceiling.js').createCeilingRules>} CeilingRules */
/** @typedef {ReturnType<typeof import('./layout.js').createLayoutRules>} LayoutRules */
/** The configuration Auto design receives for the current wardrobe.
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read.
 * @param {import('./context.js').GeometryContext} ctx
 * @param {CeilingRules & LayoutRules} deps Rules from the modules created before this one. */
export function createPlannerConfigRules(ctx, deps) {
    const { getDesign, getBudget, fittings, studioCtx } = ctx;
    const { shapeInfo, widths } = deps;

    function planCfg() {
        const c = plannerConfig();
        return getDesign().profile.engaged ? c : { ...c, needs: { short: 0, long: 0, pants: 0, folded: 0, shoes: 0, small: 0 }, upper: 'more', reach: 210, seasonalAboveReach: false };
    }
    function plannerConfig() {
        // Whole-cabinet Auto design starts from the envelope and preferences.
        // Commands that preserve fittings (such as bay autofill) pass them explicitly.
        const design = getDesign(), preset = piecePreset(studioCtx, design.piecePreset);
        const cfg = { w: design.w, h: design.h, d: design.d, budget: getBudget(), finFactor: Number(FIN[design.fin][1]), doors: design.doors, ...design.profile,
            carcass: plannerCarcass(studioCtx, design),
            ...(preset ? { piecePreset: preset.id, needs: presetNeeds(preset, design.profile.needs), upper: 'none' } : {}),
            // Only for a piece with a user of its own: how high they see into a drawer (their reach is the profile's).
            ...(design.usedBy ? { drawerTop: drawerTopOf(design) } : {}),
            // Only when a business narrows its fittings: the platform's configuration keeps its keys (cache keys, wizard.js).
            ...(fittings ? { fittings } : {}) };
        if (isRegularShape(getDesign().shape) && !hasRoundedCorner(getDesign())) return cfg;
        // A shaped wardrobe: the planner keeps every bay under the top. Steps anchored to bay
        // boundaries move with them, so those bays keep their widths.
        const shape = shapeInfo().shape, anchored = shape.top.some(p => p.partition !== undefined);
        return { ...cfg, shape, ...(anchored ? { bayWidths: widths() } : {}) };
    }
    return { plannerConfig, planCfg };
}
