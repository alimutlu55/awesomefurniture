import { MODS } from '../../wardrobe/catalog.js';
import { fittingDepthOf } from '../../wardrobe/door-fit';
import { frontRailNeeds, railFacesFront } from '../../wardrobe/interior-values';
import { interiorFloorOf } from '../../wardrobe/carcass';
import { openFloorsOf } from '../../wardrobe/open-floor';
import { openRooms } from '../open-rooms';
/** @typedef {ReturnType<typeof import('./sizes.js').createSizesRules>} SizesRules */
/** @typedef {ReturnType<typeof import('./ceiling.js').createCeilingRules>} CeilingRules */
/** @typedef {ReturnType<typeof import('./layout.js').createLayoutRules>} LayoutRules */
/** @typedef {ReturnType<typeof import('./dividers.js').createDividersRules>} DividersRules */
/** The least height of an open space that is taken for a fitting without being tapped. Centimetres. */
const USABLE_HEIGHT = 15;
/** Open spaces in a section: finding them, their centre and size, fitting into them.
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read.
 * @param {import('./context.js').GeometryContext} ctx
 * @param {SizesRules & CeilingRules & LayoutRules & DividersRules} deps Rules from the modules created before this one. */
export function createSpacesRules(ctx, deps) {
    const { getDesign, studioCtx } = ctx;
    /** The plinth under this design's carcass (none under a wall unit). */
    const floor = () => interiorFloorOf(studioCtx, getDesign());
    const { ceilingIn, ceilingOutline, ceilingTop, clearSpans, computeLayout, dividerRect, effectiveMin, ih, itemMinW, sectionDividers, widths } = deps;

    function itemFreeAbove(i, j) {
        const sec = getDesign().secs[i];
        if (!sec || !sec[j]) {
            return 0;
        }
        const lay = computeLayout(i), pos = lay[j];
        if (!pos) {
            return 0;
        }
        // A fitting may rise into a sloped top: its enclosure is cut to the angle.
        let ceiling = ceilingTop(i, pos.x0, pos.x1);
        for (let k = 0; k < sec.length; k++) {
            if (k === j) {
                continue;
            }
            const other = lay[k];
            if (pos.x0 < other.x1 - .01 && other.x0 < pos.x1 - .01) {
                if (other.relY0 >= pos.relY1 - .01 && other.relY0 < ceiling) {
                    ceiling = other.relY0;
                }
            }
        }
        for (const d of sectionDividers(i)) {
            const r = dividerRect(d);
            if (pos.x0 < r.x1 - .01 && pos.x1 > r.x0 + .01 && r.y0 >= pos.relY1 - .01) {
                ceiling = Math.min(ceiling, r.y0);
            }
        }
        return Math.max(0, Math.round((ceiling - pos.relY1) * 10) / 10);
    }
    /** The open spaces of section i. Where the section is open to the room's floor, `foot` is how far the lowest one goes on
     * under the height its floor board would have (open-floor.ts), else 0: what is clear there is `h + foot`. A fitting
     * still stands no lower than `y0`. */
    function sectionSpaces(i) {
        const bw = widths()[i], open = openFloorsOf(getDesign()).has(i);
        if (bw === undefined) {
            return [];
        }
        // Areas above the top boards are obstacles. Steps give exact boundaries;
        // a slope keeps its bounding height and records its lower edge.
        const H = ih(i), outline = ceilingOutline(i, 0, bw), roof = [];
        for (let n = 0; n < outline.length - 1; n++) {
            const a = outline[n], b = outline[n + 1];
            if (b.x - a.x > .01 && Math.max(a.y, b.y) < H - .01) {
                roof.push({ x0: a.x, x1: b.x, y0: Math.max(a.y, b.y), y1: H });
            }
        }
        // The free room cut into the largest open rectangles (open-rooms.ts): each space reaches from the boards and
        // fittings that bound it, however the boards and fittings beside it line up.
        const obstacles = computeLayout(i).map(q => ({ x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 })).concat(sectionDividers(i).map(dividerRect), roof);
        const regions = openRooms({ x0: 0, x1: bw, y0: 0, y1: H }, obstacles).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
        return regions.map(q => {
            const y1 = Math.min(q.y1, ceilingTop(i, q.x0, q.x1)), low = Math.min(y1, ceilingIn(i, q.x0, q.x1));
            return { ...q, w: q.x1 - q.x0, h: y1 - q.y0, hMin: Math.max(0, low - q.y0), sloped: y1 - low > .05, dep: fittingDepthOf(studioCtx, getDesign()).depth, y0: q.y0 + floor(), y1: y1 + floor(), foot: open && q.y0 < .01 ? floor() : 0 };
        }).filter(q => q.h > .01);
    }
    /** Centre of mass of a free space's clear area: the true middle of the room left after the
     * slope, for rectangles and any other shape. Section-local x; absolute y (like the space). */
    function spaceCentre(i, space) {
        const N = 48, x0 = space.x0, x1 = space.x1, base = space.y0, cap = space.y1;
        let area = 0, sx = 0, sy = 0;
        for (let k = 0; k < N; k++) {
            const x = x0 + (x1 - x0) * (k + .5) / N;
            const top = Math.min(cap, ceilingIn(i, x, x + .01) + floor());
            const h = Math.max(0, top - base);
            area += h;
            sx += x * h;
            sy += (base + h / 2) * h;
        }
        if (area < 1e-6) {
            return { x: (x0 + x1) / 2, y: (base + cap) / 2 };
        }
        return { x: sx / area, y: sy / area };
    }
    /** The open space `point` lies in, in section i; null when it is none, lies in another section or on a fitting (a tap
     * remembers where it was, so a tap on a kitchen unit's Shelves chooses the bay their room gives way in).
     * @param {number} i @param {{ i: number, x: number, y: number } | null} point */
    function spaceAt(i, point) {
        return (point?.i === i && sectionSpaces(i).find(q => point.x >= q.x0 - .01 && point.x <= q.x1 + .01 && point.y >= q.y0 - q.foot - .01 && point.y <= q.y1 + .01)) || null;
    }
    /** The open space of section i that `point` lies in, or without one there its highest that something can stand in (a strip
     * left under a sloped top is none, while there is another); of no height where all is taken.
     * @param {number} i @param {{ i: number, x: number, y: number } | null} point */
    function sectionSpaceMeasurements(i, point) {
        const spaces = sectionSpaces(i), selected = spaceAt(i, point);
        const top = floor() + ih(i), none = { x0: 0, x1: widths()[i] || 0, w: widths()[i] || 0, h: 0, hMin: 0, sloped: false, dep: fittingDepthOf(studioCtx, getDesign()).depth, y0: top, y1: top, foot: 0 };
        spaces.sort((a, b) => b.y1 - a.y1 || b.w * b.h - a.w * a.h);
        return selected || spaces.find(q => q.h >= USABLE_HEIGHT) || spaces[0] || none;
    }
    /** The room beside the fittings of section i, on its wider side, where a fitting of kind `k` can stand. */
    function edgeGap(i, k) {
        const bw = widths()[i], mn = effectiveMin(k), front = railFacesFront(studioCtx, getDesign(), k), minW = Math.max(25, front ? frontRailNeeds().width : MODS[k].w), lay = computeLayout(i);
        if (ih(i) < mn - .01 || !lay.some(p => p.w < bw - .05)) {
            return null;
        }
        const xs = [0, bw];
        lay.forEach(p => xs.push(p.x0, p.x1));
        const pts = [...new Set(xs.map(v => Math.round(Math.max(0, Math.min(bw, v)) * 100) / 100))].sort((a, b) => a - b), empty = [];
        for (let n = 0; n < pts.length - 1; n++) {
            const a = pts[n], b = pts[n + 1];
            empty.push(b - a <= .05 || !lay.some(p => p.x0 < b - .05 && p.x1 > a + .05));
        }
        let l = 0;
        while (l < empty.length && empty[l]) {
            l++;
        }
        let r = 0;
        while (r < empty.length - l && empty[empty.length - 1 - r]) {
            r++;
        }
        const left = l ? { w: Math.floor(pts[l] * 10) / 10, ax: 'l' } : null, right = r ? { w: Math.floor((bw - pts[pts.length - 1 - r]) * 10) / 10, ax: 'r' } : null;
        return [left, right].filter(g => g && g.w >= minW - .01 && g.w < bw - .05).sort((a, b) => b.w - a.w)[0] || null;
    }
    /** Widest part of a free space where a fitting of height h clears the top.
     * Section-local; null when no part is at least minW wide. */
    function spaceSpan(i, space, h, minW) {
        const y0 = space.y0 - floor(), spans = clearSpans(i, space.x0, space.x1, y0 + h).filter(q => q.x1 - q.x0 >= minW - .01);
        return spans.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0] || null;
    }
    /** Narrowest change that brings a fitting back under a lowered or sloped top:
     * keep its height and slide/narrow it into the tallest part of its row. */
    function narrowToFit(i, j) {
        const it = getDesign().secs[i]?.[j], lay = computeLayout(i), p = lay[j];
        if (!it || !p) {
            return null;
        }
        const others = lay.filter((q, k) => k !== j).map(q => ({ x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 })).concat(sectionDividers(i).map(dividerRect));
        const spans = clearSpans(i, 0, widths()[i], p.relY1).flatMap(q => {
            // Neighbouring fittings in the same row also limit the span.
            let pieces = [q];
            for (const o of others) {
                if (o.y0 >= p.relY1 - .01 || o.y1 <= p.relY0 + .01) {
                    continue;
                }
                pieces = pieces.flatMap(r => o.x1 <= r.x0 + .01 || o.x0 >= r.x1 - .01 ? [r] : [{ x0: r.x0, x1: Math.min(r.x1, o.x0) }, { x0: Math.max(r.x0, o.x1), x1: r.x1 }].filter(z => z.x1 - z.x0 > .01));
            }
            return pieces;
        }).filter(q => q.x1 - q.x0 >= itemMinW(it) - .01);
        if (!spans.length) {
            return null;
        }
        spans.sort((a, b) => Math.min(b.x1 - b.x0, p.w) - Math.min(a.x1 - a.x0, p.w) || Math.abs((a.x0 + a.x1) / 2 - (p.x0 + p.x1) / 2) - Math.abs((b.x0 + b.x1) / 2 - (p.x0 + p.x1) / 2));
        const q = spans[0], w = Math.floor(Math.min(p.w, q.x1 - q.x0) * 10) / 10, x = Math.max(q.x0, Math.min(q.x1 - w, p.x0));
        return { w, x: Math.round(x * 100) / 100, y: Math.round(p.relY0 * 100) / 100 };
    }
    return { sectionSpaces, spaceCentre, spaceAt, sectionSpaceMeasurements, spaceSpan, narrowToFit, edgeGap, itemFreeAbove };
}
