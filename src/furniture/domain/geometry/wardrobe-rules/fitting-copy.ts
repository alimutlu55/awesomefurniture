import type { EditorItem } from '../../../../design/domain/wardrobe/editor-design';
import { needsFloorBoard, openFloorsOf } from '../../wardrobe/open-floor';
import { EPS, NEAR, along, middle, nextAlong, openAcross, otherBays, type Box, type Span, type Strip } from './copy-places';
type Rules<F extends (...args: never[]) => unknown> = ReturnType<F>;
type Deps = Rules<typeof import('./sizes.js').createSizesRules> & Rules<typeof import('./ceiling.js').createCeilingRules> & Rules<typeof import('./layout.js').createLayoutRules>
  & Rules<typeof import('./fit.js').createFitRules> & Rules<typeof import('./dividers.js').createDividersRules> & Rules<typeof import('./spaces.js').createSpacesRules>;

/** A copy put under its original stands on something or leaves at least this much open under it. */
const OPEN_UNDER = 15;
/** A copy of a fitting, ready to be added to bay `i` at `index`, so the bay's fittings stay listed bottom to top.
 * `lower`: only a lower one fits, over the original. */
export interface FittingCopy { readonly i: number; readonly index: number; readonly item: EditorItem; readonly lower?: boolean }

/** Where a copy of a fitting goes (copy-places.ts gives the order): over it, or over the others like it and the boards
 * they stand on, with the same clear distance under it; beside it; at the same height in the next bay; under it; in the
 * nearest room that holds it. It keeps its height; only where nothing takes it whole is it made lower, to fill what is
 * left over the original. It fills the bay it lands in when the original fills its own, else keeps its width.
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read. */
export function createFittingCopyRules(ctx: import('./context.js').GeometryContext, deps: Deps) {
  const { getDesign } = ctx;
  const { computeLayout, dividerOverlaps, dividerRect, effectiveMin, fitsCeiling, floorIn, interiorFloor, itemFeasible, itemFreeAbove, sectionDividers, sectionSpaces, widths } = deps;

  type Part = Strip & { like: boolean };
  /** What stands in bay `i`, bottom to top; `like`: what a row of copies goes past, the same fitting or a shelf board. */
  function partsOf(i: number, kind: EditorItem['k'], except = -1): Part[] {
    const sec = getDesign().secs[i] ?? [];
    const fittings = computeLayout(i).map((q, j) => ({ ...along('y', { x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 }), like: sec[j]!.k === kind }));
    const boards = sectionDividers(i).map(d => ({ ...along('y', dividerRect(d)), like: d.orientation === 'horizontal' }));
    return [...fittings.filter((_, j) => j !== except), ...boards];
  }

  /** The copy of fitting `j` in bay `i`, or null where nothing in the piece takes one. */
  function fittingCopy(i: number, j: number): FittingCopy | null {
    const it = getDesign().secs[i]?.[j], pos = computeLayout(i)[j], ws = widths();
    if (!it || !pos) return null;
    const own: Strip = along('y', { x0: pos.x0, x1: pos.x1, y0: pos.relY0, y1: pos.relY1 }), h = it.h, w = pos.w, centre = middle({ lo: own.from, hi: own.to }), floors = openFloorsOf(getDesign());
    const parts = partsOf(i, it.k, j), inColumn = parts.filter(p => p.from < own.to - EPS && p.to > own.from + EPS);
    const under = own.lo - Math.max(floorIn(i, own.from, own.to), ...inColumn.filter(p => p.hi <= own.lo + EPS).map(p => p.hi)), rests = under < NEAR;
    const open = (bay: number, at: number, among: readonly Part[]) => openAcross(among, at, at + h, { lo: 0, hi: ws[bay]! });
    const fills = open(i, own.lo, parts).some(s => own.from <= s.lo + NEAR && own.to >= s.hi - NEAR);

    /** The fitting at `x`, `width` wide, standing at `y` in a bay, when it fits there and moves nothing. */
    function place(bay: number, x: number, width: number, y: number, height = h): FittingCopy | null {
      const bw = ws[bay]!, sec = getDesign().secs[bay];
      // A knee space holds nothing that stands on a floor board or hangs across the knees.
      if (bay !== i && floors.has(bay) && needsFloorBoard(it!.k)) return null;
      if (!sec || y < -EPS || width > bw + EPS || (Math.abs(width - w) > NEAR && !itemFeasible(it!.k, width))) return null;
      const { ax: _ax, x: _x, w: _w, ...rest } = it!, spare = bw - width;
      const across = spare < EPS ? {} : { w: width, ...(x < EPS ? { ax: 'l' as const } : x > spare - EPS ? { ax: 'r' as const } : Math.abs(x - spare / 2) < EPS ? {} : { x }) };
      const item: EditorItem = { ...rest, ...across, h: height, y: Math.round(y * 100) / 100 };
      const was = computeLayout(bay), now = computeLayout(bay, [...sec, item]), q = now[now.length - 1]!;
      const clear = now.slice(0, -1).every((r, k) => Math.abs(r.relY0 - was[k]!.relY0) < EPS
        && (q.x0 >= r.x1 - EPS || r.x0 >= q.x1 - EPS || q.relY0 >= r.relY1 - EPS || r.relY0 >= q.relY1 - EPS));
      if (!clear || dividerOverlaps(bay, [q]) || !fitsCeiling(bay, q, item)) return null;
      const over = was.findIndex(r => r.relY0 > q.relY0 + EPS);
      return { i: bay, index: over < 0 ? sec.length : over, item };
    }
    /** Where it may stand across an open stretch: filling it, or at its own width in line with the original, else at an end. */
    const across = (s: Span, bay: number): [x: number, width: number][] => {
      if (fills) return [[s.lo, s.hi - s.lo]];
      if (s.hi - s.lo < w - EPS) return [];
      const spare = ws[bay]! - w, same = own.from < EPS ? 0 : own.to > ws[i]! - EPS ? spare : bay === i ? own.from : spare * own.from / Math.max(EPS, ws[i]! - w);
      const end = s.hi - w, near = Math.max(s.lo, Math.min(end, same));
      return [...new Set([near, s.lo, end])].map(x => [x, w]);
    };
    /** Down onto what is under it there: a narrow fitting that rests on something never hangs in mid-air. */
    const settled = (bay: number, x: number, at: number) => Math.max(0, floorIn(bay, x, x + w), ...partsOf(bay, it.k)
      .filter(p => p.hi <= at + EPS && p.from < x + w - EPS && p.to > x + EPS).map(p => p.hi));

    const next = (way: 1 | -1) => {
      const y = nextAlong(parts, own, way > 0 ? under : itemFreeAbove(i, j), way, p => p.like, h);
      if (y === null) return null;
      const open = y - settled(i, pos.x0, y);
      return way < 0 && open > NEAR && open < OPEN_UNDER ? null : place(i, pos.x0, w, y);
    };
    const beside = () => {
      for (const bay of [i, ...otherBays(i, ws.length)]) {
        const spots = open(bay, own.lo, partsOf(bay, it.k)).flatMap(s => across(s, bay))
          .sort((a, b) => bay === i ? Math.abs(a[0] - own.from) - Math.abs(b[0] - own.from) || b[0] - a[0] : Math.abs(a[0] + a[1] / 2 - centre) - Math.abs(b[0] + b[1] / 2 - centre));
        for (const [x, width] of spots) {
          const copy = place(bay, x, width, rests && !fills ? settled(bay, x, own.lo) : own.lo);
          if (copy) return copy;
        }
      }
      return null;
    };
    const nearest = () => {
      for (const bay of [i, ...otherBays(i, ws.length)]) {
        const rooms = (sectionSpaces(bay) as Box[]).map(q => along('y', { ...q, y0: q.y0 - interiorFloor(), y1: q.y1 - interiorFloor() }))
          .filter(room => room.hi - room.lo >= h - EPS).sort((a, b) => Math.abs(a.lo - own.lo) - Math.abs(b.lo - own.lo));
        for (const room of rooms) for (const [x, width] of across({ lo: room.from, hi: room.to }, bay)) {
          const copy = place(bay, x, width, room.lo);
          if (copy) return copy;
        }
      }
      return null;
    };
    const lower = () => {
      const left = itemFreeAbove(i, j), copy = left < h && left >= effectiveMin(it.k) ? place(i, pos.x0, w, own.hi, left) : null;
      return copy && { ...copy, lower: true };
    };
    return next(1) ?? beside() ?? next(-1) ?? nearest() ?? lower();
  }
  return { fittingCopy };
}
