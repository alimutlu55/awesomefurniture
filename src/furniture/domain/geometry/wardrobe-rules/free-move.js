/**
 * The steps of a free move (movement.js planFreeMove): a fitting dropped anywhere in a bay. Where it lands and at what size,
 * what it saves of that, what the fittings left behind keep of their place, what is wrong with the bays then, and how the
 * place is said. Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres, from the bay's left and its base board.
 */
import { WardrobePlanner } from '../../planner/wardrobe-planner.js';

/** @typedef {{ x0: number; x1: number; y0: number; y1: number }} Box What a drop meets: a fitting or a board. */
/** @typedef {{ x0: number; x1: number; relY0: number; relY1: number }} Laid A fitting as its bay lays it out (layout.js). */
/** @typedef {NonNullable<ReturnType<typeof WardrobePlanner.placeItem>>} Place Where it goes, and what it snapped to there. */
/** @typedef {{ place: Place; w: number; h: number }} Landing Where it lands, and the size it takes there. */
/** @typedef {import('../../../../design/domain/wardrobe/editor-design').EditorItem} EditorItem */
/** What is dropped and where: the bay's clear width and height, the fitting's own size and the least it can be, its left
 * and foot as the pointer has them (`want`), whether it snaps, and what stands in the bay.
 * @typedef {object} Drop
 * @property {number} bw
 * @property {number} H
 * @property {number} w
 * @property {number} h
 * @property {number} minW
 * @property {number} minH
 * @property {{ x: number; y: number } | undefined} want
 * @property {boolean} snap
 * @property {Box[]} others */
/** The bays a move changes, as they will be: which ones, every bay's width and fittings, the fitting moved, and where each
 * fitting stood before.
 * @typedef {object} Moved
 * @property {number[]} bays
 * @property {number[]} ws
 * @property {EditorItem[][]} secs
 * @property {EditorItem} item
 * @property {Map<EditorItem, Laid>} before */

export const tenth = v => Math.round(v * 10) / 10;
const hundredth = v => Math.round(v * 100) / 100;

/** The fittings of a bay as a drop meets them, all but the one at `except`.
 * @param {Laid[]} layout @param {number} except @returns {Box[]} */
export const standing = (layout, except) => layout.map(q => ({ x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 })).filter((_, j) => j !== except);

/** Whether a fitting would land where it stands. @param {Laid} here @param {Place} place */
export const sameSpot = (here, place) => Math.abs(here.x0 - place.x) < .01 && Math.abs(here.relY0 - place.y) < .01;

/** Where a fitting `w` by `h` goes in the bay, nearest where it is wanted; null where nothing takes it.
 * @param {Drop} drop @param {number} w @param {number} h @param {Drop['want']} want */
const placeIn = (drop, w, h, want) => WardrobePlanner.placeItem({ bw: drop.bw, H: drop.H, w, h, want, snap: drop.snap, grid: .1, others: drop.others });

/** The clear stretch along one axis round `at`, from 0 to `end`, between what crosses the band on the other axis.
 * @param {Box[]} others @param {'x' | 'y'} axis @param {{ lo: number; hi: number }} band @param {number} at @param {number} end */
function clearRound(others, axis, band, at, end) {
    let lo = 0, hi = end;
    for (const o of others) {
        const [from, to, start, stop] = axis === 'x' ? [o.x0, o.x1, o.y0, o.y1] : [o.y0, o.y1, o.x0, o.x1];
        if (stop <= band.lo + .01 || start >= band.hi - .01) continue;
        if (to <= at + .01) lo = Math.max(lo, to);
        else if (from >= at - .01) hi = Math.min(hi, from);
    }
    return { lo, hi };
}

/** If the fitting cannot move as it is (a full-width rail dragged beside an L-corner or into a tighter room), it is refitted
 * to the clear open span around the pointer, within its legal least width and height; null where that is no smaller than
 * it is, or too small for it. @param {Drop} drop @returns {Landing | null} */
function refitAround(drop) {
    const { bw, H, w, h, minW, minH, want, others } = drop;
    const cx = Math.max(0, Math.min(bw, (want?.x ?? 0) + w / 2)), cy = Math.max(0, Math.min(H, (want?.y ?? 0) + h / 2));
    const band = Math.min(h, H), foot = Math.max(0, Math.min(H - band, want?.y ?? cy - band / 2));
    const across = clearRound(others, 'x', { lo: foot, hi: foot + band }, cx, bw), up = clearRound(others, 'y', across, cy, H);
    const fitW = Math.min(w, hundredth(across.hi - across.lo)), fitH = Math.min(h, hundredth(up.hi - up.lo));
    const takes = fitW >= minW - .01 && fitH >= minH - .01, smaller = fitW < Math.min(w, bw) - .01 || fitH < h - .01;
    const place = takes && smaller ? placeIn(drop, fitW, fitH, { x: cx - fitW / 2, y: cy - fitH / 2 }) : null;
    return place && { place, w: fitW, h: fitH };
}

/** Where the fitting lands and how large: as it is, or refitted where nothing takes it or it would not leave its place
 * (`here`: where it stands in this bay, null when it comes from another) though it is wanted more than 2 cm away. Null: no
 * free space. @param {Drop} drop @param {Laid | null} here @returns {Landing | null} */
export function landingOf(drop, here) {
    const { want } = drop, w = Math.min(drop.w, drop.bw), place = placeIn(drop, w, drop.h, want), asItIs = place && { place, w, h: drop.h };
    const stuck = place && here && sameSpot(here, place) && (Math.abs((want?.x ?? place.x) - place.x) > 2 || Math.abs((want?.y ?? place.y) - place.y) > 2);
    return place && !stuck ? asItIs : refitAround(drop) ?? asItIs;
}

/** The fitting as it is saved in its new place: another height only where it was refitted, a width only where it does not
 * fill the bay, then the side it stands at when it meets one, else how far from the left it stands (in the middle: neither).
 * @param {EditorItem} it @param {Landing} landing @param {number} bw The bay's clear width. @returns {EditorItem} */
export function placedItem(it, { place, w, h }, bw) {
    const next = { ...it };
    delete next.ax;
    delete next.x;
    if (Math.abs(h - it.h) >= .01) next.h = hundredth(h);
    if (Math.abs(w - bw) < .01) {
        delete next.w;
    }
    else {
        next.w = hundredth(w);
        const spare = bw - w;
        if (place.x < .01) {
            next.ax = 'l';
        }
        else if (place.x > spare - .01) {
            next.ax = 'r';
        }
        else if (Math.abs(place.x - spare / 2) >= .01) {
            next.x = place.x;
        }
    }
    next.y = place.y;
    return next;
}

/** Gives each fitting of a bay that the move would let down or push up the height it stood at (a copy, put in `items`), and
 * says whether any was: the bay is then laid out again. @param {EditorItem[]} items @param {Laid[]} layout @param {Moved} moved */
function heldWhereTheyStood(items, layout, { item, before }) {
    let changed = false;
    items.forEach((o, j) => {
        const was = before.get(o);
        if (o === item || !was || Number.isFinite(o.y) || Math.abs(was.relY0 - layout[j].relY0) < .01) {
            return;
        }
        items[j] = { ...o, y: hundredth(was.relY0) };
        before.set(items[j], was);
        changed = true;
    });
    return changed;
}

/** The changed bays laid out, every fitting but the moved one where it stood. Changes the plan's own bays (`moved.secs`).
 * @template {Laid} L @param {Moved} moved @param {(i: number, items: EditorItem[], bw: number) => L[]} computeLayout
 * @returns {Record<number, L[]>} */
export function settleLayouts(moved, computeLayout) {
    const layouts = /** @type {Record<number, L[]>} */ ({});
    for (let pass = 0; pass <= 24; pass++) {
        let changed = false;
        for (const i of moved.bays) {
            layouts[i] = computeLayout(i, moved.secs[i], moved.ws[i]);
            if (heldWhereTheyStood(moved.secs[i], layouts[i], moved)) changed = true;
        }
        if (!changed) {
            break;
        }
    }
    return layouts;
}

/** Whether fitting `j` of a bay stands in one listed before it. @param {Laid[]} layout @param {number} j */
export function overlapsEarlier(layout, j) {
    const p = layout[j];
    return layout.some((q, k) => k < j && p.x0 < q.x1 - .01 && q.x0 < p.x1 - .01 && p.relY0 < q.relY1 - .01 && q.relY0 < p.relY1 - .01);
}

/** What is wrong with the changed bays, null for nothing: first a board in the way in any of them, then, fitting by fitting,
 * the top and the fittings before it. @param {Pick<Moved, 'bays' | 'secs'>} moved @param {Record<number, Laid[]>} layouts
 * @param {{ dividerOverlaps: (i: number, layout: Laid[]) => boolean; fitsCeiling: (i: number, q: Laid, it: EditorItem) => boolean }} rules */
export function overlapProblem({ bays, secs }, layouts, { dividerOverlaps, fitsCeiling }) {
    if (bays.some(i => dividerOverlaps(i, layouts[i]))) {
        return 'This placement would overlap a divider.';
    }
    for (const i of bays) {
        for (let j = 0; j < secs[i].length; j++) {
            if (!fitsCeiling(i, layouts[i][j], secs[i][j])) {
                return 'Not enough height under the top in section ' + (i + 1) + '.';
            }
            if (overlapsEarlier(layouts[i], j)) {
                return 'This placement would overlap another item.';
            }
        }
    }
    return null;
}

/** How the move is said: its bay (`to`, from 0), how far from the left and the floor it stands, and what brought it there.
 * @param {number} to @param {number} left @param {Place} place */
export function moveNote(to, left, place) {
    const bits = [
        place.snapX && (place.snapX === 'neighbour' ? 'aligned sideways' : 'snapped ' + place.snapX),
        place.snapY && (place.snapY === 'neighbour' ? 'aligned vertically' : 'snapped to ' + place.snapY),
        place.pushed && 'nudged clear of a neighbour',
    ].filter(Boolean);
    return 'Move · section ' + (to + 1) + ' · ' + tenth(left) + ' cm from left · ' + tenth(place.y) + ' cm from floor' + (bits.length ? ' · ' + bits.join(', ') : '');
}
