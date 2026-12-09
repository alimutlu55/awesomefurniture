import { installationKind, kitchenUnit } from '../../kitchen/kitchen-units';
import { WardrobePlanner } from '../../planner/wardrobe-planner.js';
import { MODS } from '../../wardrobe/catalog.js';
import { wardrobePanelThickness } from '../../wardrobe/carcass';
import { hasTrait } from '../../wardrobe/fittings';
import { MIN_WARDROBE_WIDTH } from '../../wardrobe/cabinet-limits';
/** Fitting size rules: minimum widths and heights, feasibility, new items, bay counts.
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read.
 * @param {import('./context.js').GeometryContext} ctx
 * @param {{}} deps Rules from the modules created before this one. */
export function createSizesRules(ctx, deps) {
    const { getDesign } = ctx;
    void deps;

    const stock = () => wardrobePanelThickness(getDesign());
    const maxN = () => Math.max(1, Math.min(6, Math.floor((getDesign().w - stock()) / (25 + stock()))));
    const itemMinW = it => it.front ? 55 : MODS[it.k].w;
    function effectiveMin(k) {
        return k === 'long' ? Math.max(MODS[k].mn, WardrobePlanner.longMin(getDesign().profile.longDrop)) : MODS[k].mn;
    }
    function itemFeasible(k, w) {
        const m = MODS[k], front = (k === 'short' || k === 'long') && getDesign().d < 55;
        // An appliance or mechanism made in set widths (an oven, a corner pull-out) fits only bays up to its widest.
        return getDesign().d >= (front ? 35 : m.d) && w >= (front ? 55 : m.w) && w <= m.mw + .01 && !(k === 'lift' && !getDesign().profile.allowLift);
    }
    /** What stops fitting `k` going in a space `w` wide and `h` tall (cm), or null when nothing does: switched off, or
     * too narrow, too wide, too shallow or too low, with what it needs. The same checks as itemFeasible and effectiveMin. */
    function fitShortfall(k, w, h) {
        const m = MODS[k], front = (k === 'short' || k === 'long') && getDesign().d < 55, needW = front ? 55 : m.w, needD = front ? 35 : m.d, mn = effectiveMin(k);
        if (k === 'lift' && !getDesign().profile.allowLift) return { what: 'off', need: 0, have: 0 };
        if (w < needW - .01) return { what: 'width', need: needW, have: w };
        if (w > m.mw + .01) return { what: 'wide', need: m.mw, have: w };
        if (getDesign().d < needD) return { what: 'depth', need: needD, have: getDesign().d };
        if (h < mn - .01) return { what: 'height', need: mn, have: h };
        return null;
    }
    function newItem(k, h) {
        return { k, h, purpose: MODS[k].purpose, ...((k === 'short' || k === 'long') && getDesign().d < 55 ? { front: true } : {}) };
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
        const w = it.w ? Math.min(it.w, bw) : bw, front = (it.k === 'short' || it.k === 'long') && getDesign().d < 55, m = MODS[it.k];
        return getDesign().d >= (front ? 35 : m.d) && w >= (front ? 55 : m.w) - .01 && !(it.k === 'lift' && !getDesign().profile.allowLift);
    };
    return { itemMinW, effectiveMin, itemFeasible, fitShortfall, newItem, splitFor, okItem, bayMinW, minTotal, maxN };
}
