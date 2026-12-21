import { resolveShape, ceilingPieces, ceilingMin, ceilingMax, ceilingPolyline, fitSpans, sectionOrigins } from '../../wardrobe/shape/wardrobe-shape';
import { MIN_CUT_BOARD, bestWindowClear, clipBelowTop } from '../../wardrobe/shape/angle-cut';
import { interiorFloorOf, wardrobePanelThickness } from '../../wardrobe/carcass';
import { floorPolyline } from '../../wardrobe/shape/bottom-profile';
import { pieceSidesFrom } from '../../make/method-parts';
/** The wardrobe top: clear height over any span, its outline, and cutting shapes to its angle.
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read.
 * @param {import('./context.js').GeometryContext} ctx
 * @param {{}} deps Rules from the modules created before this one. */
/** How far a board may meet the top and still only touch it, cm: what the fit proof calls touching (fit/fit-proof.ts TOUCH). */
const TOUCHING = .005;
export function createCeilingRules(ctx, deps) {
    const { getDesign, studioCtx } = ctx;
    /** The plinth under this design's carcass (none under a wall unit). */
    const floor = () => interiorFloorOf(studioCtx, getDesign());
    void deps;

    /** Resolved skeleton for the current design: every section's clear height comes
     * from the same top profile, whatever template created it. */
    function shapeInfo() {
        const shape = resolveShape(studioCtx, getDesign());
        return { shape, pieces: ceilingPieces(shape, wardrobePanelThickness(studioCtx, getDesign())), origins: sectionOrigins(studioCtx, getDesign()) };
    }
    const floor2 = v => Math.floor(v * 100 + 1e-6) / 100;
    /** Clear height above the base board over a section-local span (lowest point). */
    function ceilingIn(i, x0, x1) {
        const { pieces, origins } = shapeInfo(), o = origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        return floor2(ceilingMin(pieces, o + Math.min(x0, x1), o + Math.max(x0, x1)) - floor());
    }
    /** Highest clear point over a section-local span. */
    function ceilingTop(i, x0, x1) {
        const { pieces, origins } = shapeInfo(), o = origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        return floor2(ceilingMax(pieces, o + Math.min(x0, x1), o + Math.max(x0, x1)) - floor());
    }
    /** Section-local underside of the top, left to right, relative to the base board. */
    function ceilingOutline(i, x0, x1) {
        const { pieces, origins } = shapeInfo(), o = origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        return ceilingPolyline(pieces, o + x0, o + x1).map(p => ({ x: p.x - o, y: p.y - floor() }));
    }
    /** Section-local floor of the clear interior, left to right, relative to the base board: flat at 0, up a rounded
     * bottom corner's inner face (bottom-profile.ts). */
    function floorOutline(i, x0, x1) {
        const o = shapeInfo().origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        return floorPolyline(studioCtx, getDesign(), pieceSidesFrom(getDesign()), o + x0, o + x1).map(p => ({ x: p.x - o, y: p.y - floor() }));
    }
    /** Highest point of the floor over a section-local span, relative to the base board: 0, or up a rounded bottom
     * corner's inner face (bottom-profile.ts). */
    function floorIn(i, x0, x1) {
        const o = shapeInfo().origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        const line = floorPolyline(studioCtx, getDesign(), pieceSidesFrom(getDesign()), o + Math.min(x0, x1), o + Math.max(x0, x1));
        return line.length > 2 ? Math.max(0, ...line.map(p => p.y - floor())) : 0;
    }
    /** Parts of a section span with at least `top` cm of clear height. */
    function clearSpans(i, x0, x1, top) {
        const { pieces, origins } = shapeInfo(), o = origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        return fitSpans(pieces, o + x0, o + x1, top + floor() - 1e-6).map(q => ({ x0: q.x0 - o, x1: q.x1 - o }));
    }
    /** What is cut of a fitting's shelf that would meet the top: one that meets it by up to a millimetre lies whole millimetres
     * lower, clear of it; any other is cut to the longest stretch that clears it, as a loose shelf is (dividers.js
     * visibleRect), or not at all where none is long enough.
     * @param {number} i @param {{ x0: number; x1: number; y0: number; y1: number }} board Section-local x, y from the piece's foot. */
    function boardUnder(i, board) {
        const { pieces, origins } = shapeInfo(), o = origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        const over = board.y1 - ceilingMin(pieces, o + board.x0, o + board.x1);
        if (over <= TOUCHING) return [board];
        if (over <= .1 + 1e-6) {
            const drop = Math.ceil(over * 10 - 1e-4) / 10;
            return [{ ...board, y0: board.y0 - drop, y1: board.y1 - drop }];
        }
        const best = clearSpans(i, board.x0, board.x1, board.y1 - floor()).sort((p, q) => (q.x1 - q.x0) - (p.x1 - p.x0))[0];
        return best && best.x1 - best.x0 >= MIN_CUT_BOARD - .01 ? [{ ...board, x0: best.x0, x1: best.x1 }] : [];
    }
    /** Highest clear height (relative) that a window of width w inside a span reaches everywhere. */
    function windowClear(i, x0, x1, w) {
        const { pieces, origins } = shapeInfo(), o = origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        return floor2(bestWindowClear(pieces, o + x0, o + x1, w) - floor());
    }
    /** Outline of a section-local rectangle cut to the top; x section-local, y absolute. */
    function cutOutline(i, x0, x1, y0, y1) {
        const { pieces, origins } = shapeInfo(), o = origins[i] ?? wardrobePanelThickness(studioCtx, getDesign());
        return clipBelowTop(pieces, o + x0, o + x1, y0, y1).map(poly => poly.map(p => ({ x: p.x - o, y: p.y })));
    }
    return { shapeInfo, floor2, floorIn, floorOutline, ceilingIn, ceilingTop, ceilingOutline, clearSpans, boardUnder, windowClear, cutOutline };
}
