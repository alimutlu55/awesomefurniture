import { WardrobePlanner } from '../../planner/wardrobe-planner.js';
import { MODS } from '../../wardrobe/catalog.js';
import { interiorFloorOf } from '../../wardrobe/carcass';
import { fittingDepthNeed } from '../../wardrobe/interior-values';
import { resolveVerticalEdge } from './edge-resize';
import { landingOf, moveNote, overlapProblem, overlapsEarlier, placedItem, sameSpot, settleLayouts, standing } from './free-move.js';
/** @typedef {ReturnType<typeof import('./sizes.js').createSizesRules>} SizesRules */
/** @typedef {ReturnType<typeof import('./layout.js').createLayoutRules>} LayoutRules */
/** @typedef {ReturnType<typeof import('./fit.js').createFitRules>} FitRules */
/** @typedef {ReturnType<typeof import('./dividers.js').createDividersRules>} DividersRules */
/** @typedef {ReturnType<typeof import('./spaces.js').createSpacesRules>} SpacesRules */
const tenth = v => Math.round(v * 10) / 10;
/** The fitting as another bay takes it: its width kept where the bay is wider, standing at `ax` (given none, at the side it
 * stands at); null where the bay is narrower than it is. */
function transferred(item, sourceWidth, destWidth, ax = item.ax || 'c') {
    const next = { ...item }, w = WardrobePlanner.itemWidth(item, sourceWidth);
    if (w > destWidth + .01) {
        return null;
    }
    if (Math.abs(w - destWidth) < .01) {
        delete next.w;
    }
    else {
        next.w = w;
    }
    if (ax === 'c') {
        delete next.ax;
    }
    else {
        next.ax = ax;
    }
    delete next.x; // an explicit x offset would override the alignment
    return next;
}
/** Puts the moved fitting in its slot and `other`, the one it changes places with, where it stood; without one, what stands in
 * the slot and over it goes up. Changes `secs`, the plan's own; answers the index the moved fitting has. */
function restack(secs, from, to, slot, moved, other) {
    if (other) {
        secs[from.i][from.j] = other;
        secs[to][slot] = moved;
        return slot;
    }
    secs[from.i].splice(from.j, 1);
    const index = slot - (to === from.i && slot > from.j ? 1 : 0);
    secs[to].splice(index, 0, moved);
    return index;
}
/** Moving, swapping and resizing fittings: plans that are checked before they are applied (a copy's place: fitting-copy.ts;
 * the steps of a free move: free-move.js).
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read.
 * @param {import('./context.js').GeometryContext} ctx
 * @param {SizesRules & LayoutRules & FitRules & DividersRules & SpacesRules} deps Rules from the modules created before this one. */
export function createMovementRules(ctx, deps) {
    const { getDesign, studioCtx } = ctx;
    /** The plinth under this design's carcass (none under a wall unit). */
    const floor = () => interiorFloorOf(studioCtx, getDesign());
    const { computeLayout, dividerOverlaps, dividerRect, effectiveMax, effectiveMin, fitsCeiling, floorIn, free, ih, itemFreeAbove, itemMinW, sectionDividers, widths } = deps;

    /** Whether a fitting laid out at `p` in a bay `bw` wide has less than it needs: a height it can be, its least width, a bay
     * as wide as it is, a piece deep enough. */
    function losesItsSize(item, p, bw) {
        const m = MODS[item.k];
        return !m || !Number.isFinite(item.h) || item.h < effectiveMin(item.k) - .01 || p.w < itemMinW(item) - .01 || item.w > bw + .01
            || getDesign().d < fittingDepthNeed(studioCtx, getDesign(), item.k, m.d, !!item.front);
    }
    /** What is wrong with bay `i` as a stacked move would leave it, null for nothing: a board in the way, then, fitting by
     * fitting, its size, the top and the fittings before it. */
    function stackProblem(i, items, layout, bw) {
        if (dividerOverlaps(i, layout)) {
            return 'This placement would overlap a divider.';
        }
        for (let j = 0; j < items.length; j++) {
            if (losesItsSize(items[j], layout[j], bw)) {
                return 'A module would lose its required width, depth, or clearance.';
            }
            if (!fitsCeiling(i, layout[j], items[j])) {
                return 'Not enough height in section ' + (i + 1) + '. The whole stack must fit under the top.';
            }
            if (overlapsEarlier(layout, j)) {
                return 'This placement would overlap another item.';
            }
        }
        return null;
    }
    function planItemMove(from, to, slot, swap = false, align) {
        const ws = widths(), it = getDesign().secs[from.i]?.[from.j], target = getDesign().secs[to]?.[slot];
        const fail = reason => ({ valid: false, reason });
        if (!it || to < 0 || to >= getDesign().n || !Number.isInteger(slot)) {
            return fail('Choose a destination inside the wardrobe.');
        }
        if (swap && (!target || (to === from.i && slot === from.j))) {
            return fail('Choose another item to swap with.');
        }
        const secs = getDesign().secs.map(a => a.slice()), sourcePos = computeLayout(from.i)[from.j];
        const moved = transferred(it, ws[from.i], ws[to], swap ? (target.ax || 'c') : align);
        if (!moved) {
            return fail('This item is wider than section ' + (to + 1) + '. Resize it before moving.');
        }
        const other = swap ? transferred(target, ws[to], ws[from.i], it.ax || 'c') : null;
        if (swap && !other) {
            return fail('The other item is too wide for the source section.');
        }
        if (!swap && (slot < 0 || slot > secs[to].length)) {
            return fail('Choose a valid stack position.');
        }
        const index = restack(secs, from, to, slot, moved, other);
        const affected = [...new Set([from.i, to])], layouts = {};
        for (const i of affected) {
            layouts[i] = computeLayout(i, secs[i], ws[i]);
            const problem = stackProblem(i, secs[i], layouts[i], ws[i]);
            if (problem) {
                return fail(problem);
            }
        }
        const unchanged = affected.every(i => JSON.stringify(secs[i]) === JSON.stringify(getDesign().secs[i]));
        const reason = unchanged ? 'Already in this position.' : (swap ? 'Swap' : 'Move') + ' · section ' + (to + 1) + ' · ' + tenth(layouts[to][index].y0) + ' cm from floor';
        return { valid: true, unchanged, secs, to, index, moved, swap, layouts, sourcePos, from, reason };
    }
    function planFreeMove(from, to, want, opts = {}) {
        const ws = widths(), it = getDesign().secs[from.i]?.[from.j], fail = reason => ({ valid: false, reason });
        if (!it || to < 0 || to >= getDesign().n) {
            return fail('Drop inside a section. Outside the wardrobe cancels the move.');
        }
        const m = MODS[it.k], w = WardrobePlanner.itemWidth(it, ws[from.i]), minW = itemMinW(it), minH = effectiveMin(it.k);
        if (minW > ws[to] + .01) {
            return fail('This item is wider than section ' + (to + 1) + '. Resize it before moving.');
        }
        if (getDesign().d < fittingDepthNeed(studioCtx, getDesign(), it.k, m.d, !!it.front)) {
            return fail('This wardrobe is too shallow for this item.');
        }
        const bays = [...new Set([from.i, to])], old = {}, before = new Map();
        for (const i of bays) {
            old[i] = computeLayout(i);
            getDesign().secs[i].forEach((o, j) => before.set(o, old[i][j]));
        }
        const sameBay = to === from.i, here = before.get(it), others = standing(old[to], sameBay ? from.j : -1).concat(sectionDividers(to).map(dividerRect));
        const landing = landingOf({ bw: ws[to], H: ih(to), w, h: it.h, minW, minH, want, snap: !opts.free, others }, sameBay ? here : null);
        if (!landing) {
            return fail('No free space in section ' + (to + 1) + ' for a ' + tenth(w) + ' × ' + tenth(it.h) + ' cm item.');
        }
        if (sameBay && sameSpot(here, landing.place) && Math.abs(landing.w - w) < .01 && Math.abs(landing.h - it.h) < .01) {
            return { valid: true, unchanged: true, reason: 'Already in this position.', to, index: from.j, layouts: old };
        }
        const next = placedItem(it, landing, ws[to]), secs = getDesign().secs.map(a => a.slice());
        // In its own bay it keeps its place in the list; in another it is the last.
        secs[from.i].splice(from.j, 1);
        const index = sameBay ? from.j : secs[to].length;
        secs[to].splice(index, 0, next);
        const layouts = settleLayouts({ bays, ws, secs, item: next, before }, computeLayout), problem = overlapProblem({ bays, secs }, layouts, { dividerOverlaps, fitsCeiling });
        if (problem) {
            return fail(problem);
        }
        return { valid: true, unchanged: false, secs, to, index, moved: next, swap: false, layouts, sourcePos: old[from.i][from.j], from, reason: moveNote(to, layouts[to][index].x0, landing.place) };
    }
    function verticalNeighbor(i, j, direction) {
        const lay = computeLayout(i), p = lay[j];
        if (!p) {
            return -1;
        }
        const candidates = lay.map((q, k) => ({ q, k })).filter(({ q, k }) => k !== j && p.x0 < q.x1 - .01 && q.x0 < p.x1 - .01 && (direction > 0 ? q.y0 >= p.y1 - .01 : q.y1 <= p.y0 + .01));
        candidates.sort((a, b) => direction > 0 ? a.q.y0 - b.q.y0 : b.q.y1 - a.q.y1);
        return candidates[0]?.k ?? -1;
    }
    function itemYBounds(i, j) {
        const sec = getDesign().secs[i], lay = computeLayout(i), pos = lay[j];
        if (!sec || !pos) {
            return null;
        }
        // Above a rounded bottom corner's curve (ceiling.js floorIn): 0 on a flat floor.
        let lo = floorIn(i, pos.x0, pos.x1);
        for (let k = 0; k < sec.length; k++) {
            if (k === j) {
                continue;
            }
            const o = lay[k];
            if (o && pos.x0 < o.x1 - .01 && o.x0 < pos.x1 - .01 && o.relY1 <= pos.relY0 + .01) {
                lo = Math.max(lo, o.relY1);
            }
        }
        for (const d of sectionDividers(i)) {
            const r = dividerRect(d);
            if (pos.x0 < r.x1 - .01 && pos.x1 > r.x0 + .01 && r.y1 <= pos.relY0 + .01) {
                lo = Math.max(lo, r.y1);
            }
        }
        return { lo, hi: pos.relY0 + itemFreeAbove(i, j), cur: pos.relY0 };
    }
    function sectionLayoutValid(i) {
        const layout = computeLayout(i);
        return !dividerOverlaps(i, layout) && layout.every((q, j) => q.relY0 >= -.01 && fitsCeiling(i, q, getDesign().secs[i][j]) && layout.every((r, k) => j === k || q.x0 >= r.x1 - .01 || r.x0 >= q.x1 - .01 || q.relY0 >= r.relY1 - .01 || r.relY0 >= q.relY1 - .01));
    }
    /** What an edge of a fitting in bay `i` meets: the bay's fittings in order, each with the least and most height it
     * takes (it gives way to an edge that moves into it, edge-resize.ts), then its boards, which never move.
     * @returns {Array<{x0:number;x1:number;y0:number;y1:number;relY0?:number;minH?:number;maxH?:number}>} */
    function resizeObstacles(i) {
        const sec = getDesign().secs[i] || [];
        return [...computeLayout(i).map((q, j) => ({ ...q, minH: effectiveMin(sec[j].k), maxH: effectiveMax(sec[j].k) })), ...sectionDividers(i).map(d => {
                const r = dividerRect(d);
                return { ...r, y0: floor() + r.y0, y1: floor() + r.y1 };
            })];
    }
    /** Resolve a moving edge against its fixed opposite edge. The top and bottom edges follow edge-resize.ts: the edge
     * between two fittings moves both, a board and the piece's top and base stop it, and `stop` says what did. `minH`
     * and `maxH` are the fitting's own least and most height. A side edge stops at what stands beside it.
     * Pointer, keyboard, numeric edits and snap candidates all use this solver. Existing fitted sizes remain
     * reachable even if outside the current catalogue interval, so merely taking a handle cannot change size.
     * @returns {{h:number;y?:number;others?:import('./edge-resize').EdgeMove[];stop?:import('./edge-resize').EdgeStop;w?:undefined;x?:undefined}
     *   | {w:number;x:number;h?:undefined;y?:undefined;others?:undefined;stop?:undefined}} */
    function itemEdgeSize(g, edge, delta, neighbors, index, minW, minH, maxH) {
        const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), round = v => Math.round(v * 10) / 10;
        if (edge === 'top' || edge === 'bottom') {
            return resolveVerticalEdge(g, edge, delta, neighbors, index, minH, maxH, floor());
        }
        const left = g.x0 - g.bayL, right = g.x1 - g.bayL;
        let low = 0, high = g.bw;
        neighbors.forEach((q, j) => {
            if (j === index || q.y0 >= g.y1 - .01 || q.y1 <= g.y0 + .01) {
                return;
            }
            if (q.x1 <= left + .01) {
                low = Math.max(low, q.x1);
            }
            if (q.x0 >= right - .01) {
                high = Math.min(high, q.x0);
            }
        });
        const w = clamp(round(g.w + (edge === 'left' ? -delta : delta)), Math.min(minW, g.w), edge === 'left' ? right - low : high - left);
        return { w, x: edge === 'left' ? right - w : left };
    }
    function widthEdgeFor(g) {
        return g.gapR < .05 && g.gapL > .05 ? 'left' : 'right';
    }
    return { planItemMove, planFreeMove, verticalNeighbor, itemYBounds, sectionLayoutValid, resizeObstacles, itemEdgeSize, widthEdgeFor };
}
