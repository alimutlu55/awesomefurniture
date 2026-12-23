import { MAX_BAYS } from '../../../../design/domain/wardrobe/bays';
import { installationKind, kitchenUnit } from '../../../../design/domain/kitchen/kitchen-units';
import { WardrobePlanner } from '../../planner/wardrobe-planner.js';
import { MODS } from '../../wardrobe/catalog.js';
import { wardrobePanelThickness } from '../../wardrobe/carcass';
import { hasTrait, startingPurpose } from '../../../../design/domain/wardrobe/fittings';
import { setShortfall } from '../../wardrobe/fitting-sets';
import { furnitureTraits } from '../../../../design/domain/furniture/furniture-traits';
import { piecePreset } from '../../piece-presets';
import { fittingMaxHeightOf, fittingMinHeightOf, fittingUsualHeightOf } from '../../wardrobe/fitting-size-values';
import { fittingDepthNeed, frontRailNeeds, itemWidthIn, railFacesFront, railFacing } from '../../wardrobe/interior-values';
import { MIN_WARDROBE_WIDTH } from '../../../../design/domain/wardrobe/cabinet-limits';
/** Fitting size rules: minimum widths and heights, feasibility, new items, bay counts.
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read.
 * @param {import('./context.js').GeometryContext} ctx
 * @param {{}} deps Rules from the modules created before this one. */
export function createSizesRules(ctx, deps) {
    const { getDesign, studioCtx } = ctx;
    void deps;

    const stock = () => wardrobePanelThickness(studioCtx, getDesign());
    const maxN = () => Math.max(1, Math.min(MAX_BAYS, Math.floor((getDesign().w - stock()) / (25 + stock()))));
    const itemMinW = it => it.front ? frontRailNeeds().width : MODS[it.k].w;
    /** A kind's lowest and highest height on this piece (fitting-size-values.ts). A long hang may be made as low as its
     * lowest; only a new one starts at the planner's long-garment drop (usualHeight). */
    const effectiveMin = k => fittingMinHeightOf(getDesign(), k);
    const effectiveMax = k => fittingMaxHeightOf(getDesign(), k);
    /** The height a kind needs to hold what it is for: a long hang the saved long-garment drop (the planner's), every
     * other kind its lowest. A long hang may be made lower (effectiveMin) but is only chosen for a space this tall. */
    const holdsMin = k => k === 'long' ? Math.max(effectiveMin(k), WardrobePlanner.longMin(getDesign().profile.longDrop)) : effectiveMin(k);
    /** The height a new fitting takes where there is room: its usual height inside [holdsMin, effectiveMax]. */
    const usualHeight = k => fittingUsualHeightOf(getDesign(), k, holdsMin(k));
    /** Whether a kind's lowest height on this piece is above its highest (a long hang needs the planner's long-garment
     * drop, which can exceed a business's highest): then it cannot be added at all. */
    const heightsClash = k => effectiveMin(k) > effectiveMax(k) + .01;
    function itemFeasible(k, w) {
        const m = MODS[k], front = railFacesFront(studioCtx, getDesign(), k), needs = frontRailNeeds();
        // An appliance or mechanism made in set widths (an oven, a corner pull-out) fits only bays up to its widest,
        // one bought in fixed sizes (waste bins) only those a set is made for.
        const made = !setShortfall(studioCtx, getDesign(), k, w);
        return made && getDesign().d >= fittingDepthNeed(studioCtx, getDesign(), k, m.d, front) && w >= (front ? needs.width : m.w) && w <= m.mw + .01 && !(k === 'lift' && !getDesign().profile.allowLift) && !heightsClash(k);
    }
    /** What stops fitting `k` going in a space `w` wide and `h` tall (cm), or null when nothing does: switched off, or
     * too narrow, too wide, too shallow or too low, with what it needs. The same checks as itemFeasible and effectiveMin. */
    function fitShortfall(k, w, h) {
        const m = MODS[k], front = railFacesFront(studioCtx, getDesign(), k), needW = front ? frontRailNeeds().width : m.w, needD = fittingDepthNeed(studioCtx, getDesign(), k, m.d, front), mn = effectiveMin(k);
        if (k === 'lift' && !getDesign().profile.allowLift) return { what: 'off', need: 0, have: 0 };
        if (heightsClash(k)) return { what: 'limits', need: mn, have: effectiveMax(k) };
        if (w < needW - .01) return { what: 'width', need: needW, have: w };
        if (w > m.mw + .01) return { what: 'wide', need: m.mw, have: w };
        if (getDesign().d < needD) return { what: 'depth', need: needD, have: getDesign().d };
        const set = setShortfall(studioCtx, getDesign(), k, w);
        if (set) return set.what === 'depth' ? { what: 'depth', need: set.need, have: getDesign().d } : { what: 'between', need: set.under, to: set.over, have: w };
        if (h < mn - .01) return { what: 'height', need: mn, have: h };
        return null;
    }
    function newItem(k, h) {
        // A drawer in a kitchen unit starts for utensils, in a wardrobe for folded clothes; a shelf in a storage piece for
        // what its preset keeps (fittings.ts startingPurpose).
        const keeps = piecePreset(studioCtx, getDesign().piecePreset)?.keeps;
        return { k, h, purpose: startingPurpose(k, furnitureTraits(getDesign()).fittingFronts === 'overlay', keeps), ...(railFacesFront(studioCtx, getDesign(), k) ? { front: true } : {}) };
    }
    function splitFor(k) {
        return false;
    }
    const bayMinW = i => {
        const items = getDesign().secs[i] || [];
        // An empty single wardrobe can narrow to its outer limit. Fittings and
        // multiple bays keep their existing clearances and partition widths.
        const empty = getDesign().product !== 'kitchen' && getDesign().n === 1 ? MIN_WARDROBE_WIDTH - 2 * stock() : 25;
        let full = items.length ? (items.every(it => hasTrait(it.k, 'filler')) ? 1.4 : getDesign().product === 'kitchen' ? 0 : 25) : empty, L = 0, R = 0;
        for (const it of items) {
            const mw = itemMinW(it);
            if (it.w && it.ax === 'l') {
                L = Math.max(L, mw);
            }
            else if (it.w && it.ax === 'r') {
                R = Math.max(R, mw);
            }
            else {
                full = Math.max(full, mw);
            }
        }
        return Math.max(full, L + R);
    };
    const minTotal = () => {
        if (installationKind(getDesign())) return kitchenUnit(getDesign().unit).sizes.w[0];
        let t = (getDesign().n + 1) * stock();
        for (let i = 0; i < getDesign().n; i++) {
            t += bayMinW(i);
        }
        return Math.ceil(t * 10) / 10;
    };
    const okItem = (it, bw) => {
        // A rail kept through a resize faces as railFacing says: never removed for facing alone.
        const w = itemWidthIn(it, bw), front = railFacing(studioCtx, getDesign(), it.k, w), m = MODS[it.k], needs = frontRailNeeds();
        return getDesign().d >= fittingDepthNeed(studioCtx, getDesign(), it.k, m.d, front) && w >= (front ? needs.width : m.w) - .01 && !(it.k === 'lift' && !getDesign().profile.allowLift);
    };
    return { itemMinW, effectiveMin, effectiveMax, holdsMin, usualHeight, itemFeasible, fitShortfall, newItem, splitFor, okItem, bayMinW, minTotal, maxN };
}
