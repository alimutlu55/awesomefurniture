import { dividerBoardRect, horizontalDividerOrdinate, wardrobeDividerThickness, wardrobeShelfThickness } from '../../wardrobe/carcass';
import { fittingDepthOf } from '../../wardrobe/door-layout';
import { MIN_CUT_BOARD } from '../../wardrobe/shape/angle-cut';
import { shelfContact, uprightContact } from './board-contact.js';
/** @typedef {ReturnType<typeof import('./ceiling.js').createCeilingRules>} CeilingRules */
/** @typedef {ReturnType<typeof import('./layout.js').createLayoutRules>} LayoutRules */
/** Shortest vertical divider, in cm. */
const MIN_DIVIDER = 15;
/** Divider and shelf-board geometry: bounds, cuts under the top, validity, measurements (a copy's place: board-copy.ts).
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read.
 * @param {import('./context.js').GeometryContext} ctx
 * @param {CeilingRules & LayoutRules} deps Rules from the modules created before this one. */
export function createDividersRules(ctx, deps) {
    const { getDesign, studioCtx } = ctx;
    const { ceilingIn, ceilingTop, clearSpans, computeLayout, widths } = deps;

    const dividerRect = (d) => dividerBoardRect(studioCtx, getDesign(), d);
    /** The part of a board that is built: a shelf under a sloped top is cut to the longest stretch that clears
     * it, a divider to the top above it. Its outline, handle and measurements follow this, not the stored extent. */
    function visibleRect(d) {
        const r = dividerRect(d.orientation === 'vertical' ? clampDivider(d) : d);
        if (d.orientation !== 'horizontal' || !boardFit(d.i, r, 'horizontal')?.cut) {
            return r;
        }
        const best = clearSpans(d.i, r.x0, r.x1, r.y1).sort((p, q) => (q.x1 - q.x0) - (p.x1 - p.x0))[0];
        return best ? { ...r, x0: best.x0, x1: best.x1 } : r;
    }
    function dividerMeasurements(index) {
        const d = getDesign().dividers?.[index];
        if (!d) {
            return null;
        }
        const r = visibleRect(d), hor = d.orientation === 'horizontal';
        // Measure the opening to fixed neighbours. An attached perpendicular board
        // follows this board; neither it nor a cached area is the opening's boundary.
        let low = 0, high = widths()[d.i] ?? 0;
        // Above a shelf, the clear height is measured up to the top where the shelf is, not the wardrobe's tallest point.
        if (hor) {
            const mid = (r.x0 + r.x1) / 2;
            high = ceilingIn(d.i, mid - .5, mid + .5);
        }
        const items = computeLayout(d.i).map(q => ({ x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 }));
        const boards = (getDesign().dividers || []).filter((q, j) => j !== index && q.i === d.i);
        const obstacles = items.filter(q => hor || !uprightContact(q, r)).concat(boards
            .filter(q => hor ? q.orientation !== 'vertical' || !shelfContact(dividerRect(q), r)
                : q.orientation !== 'horizontal' || !uprightContact(dividerRect(q), r))
            .map(q => visibleRect(q)));
        obstacles.forEach(q => {
            if (hor) {
                if (q.x0 >= r.x1 - .01 || q.x1 <= r.x0 + .01) {
                    return;
                }
                if (q.y1 <= r.y0 + .01) {
                    low = Math.max(low, q.y1);
                }
                if (q.y0 >= r.y1 - .01) {
                    high = Math.min(high, q.y0);
                }
            }
            else {
                if (q.y0 >= r.y1 - .01 || q.y1 <= r.y0 + .01) {
                    return;
                }
                if (q.x1 <= r.x0 + .01) {
                    low = Math.max(low, q.x1);
                }
                if (q.x0 >= r.x1 - .01) {
                    high = Math.min(high, q.x0);
                }
            }
        });
        return { ...r, hor, low, high, before: Math.max(0, (hor ? r.y0 : r.x0) - low), after: Math.max(0, high - (hor ? r.y1 : r.x1)), width: r.x1 - r.x0, height: r.y1 - r.y0, depth: fittingDepthOf(studioCtx, getDesign()).depth };
    }
    function dividerBounds(d) {
        return d.area || { x0: 0, x1: widths()[d.i], y0: d.y0, y1: d.y1 };
    }
    /** A board meeting a sloped top is cut to its angle. A shelf board stays valid
     * while a whole length of at least MIN_CUT_BOARD remains; a vertical divider
     * while it reaches the top at its tallest point and keeps room below. */
    function boardFit(i, r, orientation) {
        if (r.y1 <= ceilingIn(i, r.x0, r.x1) + .01) {
            return { cut: false, length: r.x1 - r.x0 };
        }
        if (r.y1 > ceilingTop(i, r.x0, r.x1) + .01) {
            return null;
        }
        if (orientation === 'horizontal') {
            const length = Math.max(0, ...clearSpans(i, r.x0, r.x1, r.y1).map(q => q.x1 - q.x0));
            return length >= MIN_CUT_BOARD - .01 ? { cut: true, length } : null;
        }
        return ceilingIn(i, r.x0, r.x1) - r.y0 >= 10 ? { cut: true, length: r.x1 - r.x0 } : null;
    }
    /** A vertical divider stands on the base and stops at the slope over its own
     * thickness, like an item. Its stored top is the most it can be: this clamps it. */
    function clampDivider(d) {
        if (d.orientation !== 'vertical') {
            return d;
        }
        // The wanted top is remembered; the drawn top is the lower of it and the slope.
        const want = d.want ?? d.y1, r = dividerRect({ ...d, y1: want }), top = Math.min(want, ceilingIn(d.i, r.x0, r.x1));
        return { ...d, want, y1: Math.max(d.y0, top) };
    }
    function dividerValid(d, index) {
        const eff = clampDivider(d), r = dividerRect(eff), bw = widths()[eff.i];
        if (r.x0 < -.01 || r.x1 > bw + .01 || r.y0 < -.01 || !boardFit(eff.i, r, eff.orientation)) {
            return false;
        }
        // Too short to be a divider once the slope has taken its top.
        if (eff.orientation === 'vertical' && r.y1 - r.y0 < MIN_DIVIDER - .01) {
            return false;
        }
        const overlaps = q => r.x0 < q.x1 - .01 && r.x1 > q.x0 + .01 && r.y0 < q.y1 - .01 && r.y1 > q.y0 + .01;
        return !computeLayout(eff.i).some(q => overlaps({ x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 })) && !(getDesign().dividers || []).some((q, j) => j !== index && q.i === eff.i && overlaps(dividerRect(q.orientation === 'vertical' ? clampDivider(q) : q)));
    }
    function dividerOrientation(index, orientation) {
        const d = getDesign().dividers?.[index];
        if (!d) {
            return null;
        }
        if ((d.orientation || 'vertical') === orientation) {
            return { ...d };
        }
        const a = dividerBounds(d), next = { ...d, roofFit: false, area: { ...a }, orientation };
        if (orientation === 'horizontal') {
            const thickness = wardrobeShelfThickness(studioCtx, getDesign(), next);
            if (a.y1 - a.y0 < thickness + 30) {
                return null;
            }
            Object.assign(next, { x0: a.x0, x1: a.x1, y: horizontalDividerOrdinate((a.y0 + a.y1 - thickness) / 2) });
        }
        else {
            if (a.x1 - a.x0 < wardrobeDividerThickness(studioCtx, getDesign(), next) + 50) {
                return null;
            }
            Object.assign(next, { x: (a.x0 + a.x1) / 2, y0: a.y0, y1: a.y1 });
        }
        return dividerValid(next, index) ? next : null;
    }
    function sectionDividers(i) {
        return (getDesign().dividers || []).filter(d => d.i === i);
    }
    function dividerOverlaps(i, layout) {
        return sectionDividers(i).some(d => {
            const r = dividerRect(d);
            return layout.some(q => q.x0 < r.x1 - .01 && q.x1 > r.x0 + .01 && q.relY0 < r.y1 - .01 && q.relY1 > r.y0 + .01);
        });
    }
    return { dividerRect, visibleRect, sectionDividers, dividerBounds, boardFit, clampDivider, dividerValid, dividerOrientation, dividerOverlaps, dividerMeasurements };
}
