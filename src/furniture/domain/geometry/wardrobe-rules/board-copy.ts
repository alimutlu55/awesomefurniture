import { horizontalDividerOrdinate, wardrobeDividerThickness } from '../../wardrobe/carcass';
import type { EditorDivider } from '../../../../design/domain/wardrobe/editor-design';
import { EPS, NEAR, along, middle, millimetre, nextAlong, openAcross, otherBays, type Axis, type Box, type Span, type Strip } from './copy-places';
type Rules<F extends (...args: never[]) => unknown> = ReturnType<F>;
type Deps = Rules<typeof import('./ceiling.js').createCeilingRules> & Rules<typeof import('./layout.js').createLayoutRules>
  & Rules<typeof import('./dividers.js').createDividersRules> & Rules<typeof import('./spaces.js').createSpacesRules>;

/** The room a copied shelf keeps under and over it, and a divider on each side of it (as Add item gives a new one): less
 * only where the original itself stands closer. */
const ROOM = { y: 15, x: 25 } as const;
/** The least a shelf spans and a divider stands. */
const LEAST = { y: 25, x: 15 } as const;
/** A gap over a shelf less than this is what was left over, not a spacing to repeat under it. */
const SPACING = 25;

/** Without the noise of adding thicknesses (a thousandth of a centimetre). */
const tidy = (cm: number) => Math.round(cm * 1000) / 1000;

/** Where a copy of a loose shelf board or divider goes (copy-places.ts gives the order). It fills the room it lands in
 * when its original fills its own; one made shorter keeps its length and the side it stands against.
 * Part of the wardrobe rules (see ../wardrobe-geometry.js). Centimetres; only the design is read. */
export function createBoardCopyRules(ctx: import('./context.js').GeometryContext, deps: Deps) {
  const { getDesign, studioCtx } = ctx;
  const { ceilingIn, ceilingTop, clampDivider, computeLayout, dividerMeasurements, dividerRect, dividerValid, floorIn, interiorFloor, sectionDividers, sectionSpaces, widths } = deps;
  const rectOf = (d: EditorDivider): Box => dividerRect(clampDivider(d));

  /** What stands in bay `i`, seen along `axis`; `like`: a board lying the same way. */
  function partsOf(i: number, axis: Axis, except?: EditorDivider): (Strip & { like: boolean })[] {
    const fittings = computeLayout(i).map(q => ({ ...along(axis, { x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1 }), like: false }));
    const boards = (sectionDividers(i) as EditorDivider[]).filter(d => d !== except)
      .map(d => ({ ...along(axis, rectOf(d)), like: (d.orientation === 'horizontal') === (axis === 'y') }));
    return [...fittings, ...boards];
  }

  /** The copy of board `index`, ready to be added, or null where no bay has room for one. */
  function boardCopy(index: number): EditorDivider | null {
    const d: EditorDivider | undefined = getDesign().dividers?.[index], gaps = dividerMeasurements(index), ws: number[] = widths();
    if (!d || !gaps || ws[d.i] === undefined) return null;
    const shelf = d.orientation === 'horizontal', axis: Axis = shelf ? 'y' : 'x', thickness = wardrobeDividerThickness(studioCtx, getDesign(), d);
    const own = along(axis, rectOf(d)), length = own.to - own.from, centre = (own.from + own.to) / 2;
    /** How far a board can reach across bay `i` at `at`: side to side, or from the base up to the top there. */
    const bounds = (i: number, at: number): Span => shelf ? { lo: 0, hi: ws[i]! } : { lo: floorIn(i, at, at + thickness), hi: ceilingIn(i, at, at + thickness) };
    const openAt = (i: number, at: number, except?: EditorDivider) => openAcross(partsOf(i, axis, except), at, at + thickness, bounds(i, at));
    const home = openAt(d.i, own.lo, d).find(s => s.lo <= centre && s.hi >= centre) ?? { lo: own.from, hi: own.to };
    const atStart = own.from <= home.lo + NEAR, atEnd = own.to >= home.hi - NEAR;
    /** Where the copy reaches in the open stretch it lands in. */
    const reach = (s: Span): Span => {
      const size = Math.min(length, s.hi - s.lo);
      if (atStart && atEnd) return s;
      const lo = atStart ? s.lo : atEnd ? s.hi - size : Math.max(s.lo, Math.min(s.hi - size, own.from));
      return { lo, hi: lo + size };
    };
    /** A copy at `at` in the open stretch `s` of bay `i`, when it stands there with `before` and `after` clear on its two sides. */
    function place(i: number, at: number, s: Span | undefined, before: number, after: number): EditorDivider | null {
      if (!s || at < -EPS || s.hi - s.lo < LEAST[axis] - EPS) return null;
      const span = reach(s), near = partsOf(i, axis).filter(p => p.from < span.hi - EPS && p.to > span.lo + EPS);
      const end = shelf ? ceilingTop(i, span.lo, span.hi) : ws[i]!;
      const lo = Math.max(0, ...near.filter(p => p.hi <= at + EPS).map(p => p.hi)), hi = Math.min(end, ...near.filter(p => p.lo >= at + thickness - EPS).map(p => p.lo));
      if (at - lo < before - NEAR || hi - at - thickness < after - NEAR) return null;
      const { id: _id, want, roofFit: _roof, ...board } = d!;
      const toTop = atStart && atEnd && s.hi >= bounds(i, at).hi - NEAR;
      const copy: EditorDivider = shelf
        ? { ...board, i, y: tidy(horizontalDividerOrdinate(at)), x0: span.lo, x1: span.hi, area: { x0: span.lo, x1: span.hi, y0: lo, y1: hi } }
        : { ...board, i, x: tidy(at + thickness / 2), y0: span.lo, y1: span.hi, area: { x0: lo, x1: hi, y0: span.lo, y1: span.hi },
          // Up to the top it grows with the piece; a height someone chose is kept.
          ...(toTop ? { want: ceilingTop(i, 0, ws[i]!), roofFit: true } : atStart && atEnd ? {} : { want: span.lo + (want ?? d!.y1!) - d!.y0! }) };
      return dividerValid(copy, -1) ? copy : null;
    }
    /** The open stretches at `at`, the one most in line with the original first. */
    const inLine = (i: number, at: number) => openAt(i, at).sort((a, b) => Math.abs(middle(a) - centre) - Math.abs(middle(b) - centre) || b.lo - a.lo);

    // 1 and 3: the distance before it (under a shelf, left of a divider) repeated on; the one after it repeated back.
    const next = (way: 1 | -1) => {
      const gap = way > 0 ? gaps.before : gaps.after, clear = Math.min(ROOM[axis], gap);
      if (gap < (shelf && way < 0 ? SPACING : 3)) return null;
      const at = nextAlong(partsOf(d.i, axis, d).filter(p => p.like), own, gap, way, () => true);
      if (at === null) return null;
      return place(d.i, at, openAt(d.i, at).find(s => s.lo <= centre && s.hi >= centre), clear, clear);
    };
    // 2: the same place beside it. A divider in the middle of its room stands in the middle of the next one.
    const beside = () => {
      const before = Math.min(ROOM[axis], gaps.before), after = Math.min(ROOM[axis], gaps.after), centred = !shelf && Math.abs(gaps.before - gaps.after) < .2;
      for (const i of [d.i, ...otherBays(d.i, ws.length)]) {
        const at = centred && i !== d.i && gaps.before + gaps.after + thickness > ws[d.i]! - NEAR ? millimetre((ws[i]! - thickness) / 2) : own.lo;
        for (const s of inLine(i, at)) {
          const copy = place(i, at, s, before, after);
          if (copy) return copy;
        }
      }
      return null;
    };
    // 4: the middle of the nearest open room, the bay's own rooms first.
    const nearest = () => {
      for (const i of [d.i, ...otherBays(d.i, ws.length)]) {
        const rooms = (sectionSpaces(i) as Box[]).map(q => along(axis, { ...q, y0: q.y0 - interiorFloor(), y1: q.y1 - interiorFloor() }))
          .map(room => ({ room, off: Math.abs((room.lo + room.hi) / 2 - own.lo), aside: room.from < own.to - EPS && room.to > own.from + EPS ? 0 : 1 }))
          .sort((a, b) => a.aside - b.aside || a.off - b.off || b.room.lo - a.room.lo);
        for (const { room } of rooms) {
          const at = millimetre((room.lo + room.hi - thickness) / 2), mid = (room.from + room.to) / 2;
          const copy = place(i, at, openAt(i, at).find(s => s.lo <= mid && s.hi >= mid), ROOM[axis], ROOM[axis]);
          if (copy) return copy;
        }
      }
      return null;
    };
    return next(1) ?? (shelf ? null : next(-1)) ?? beside() ?? (shelf ? next(-1) : null) ?? nearest();
  }
  return { boardCopy };
}
