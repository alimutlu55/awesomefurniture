import { resolveAlignment, type AlignTarget } from '../../../../basics/domain/geometry/alignment';
import { mm, type SketchCell, type SketchRect } from '../../../../design/domain/sketch/sketch';
import { MIN_OPEN_SHELF } from '../sketch-boards';
import { boardOf, panelId, type SketchDrawing, type SketchMark, type SketchPanel } from '../sketch-panels';
import { recognize, type Recognition } from '../sketch-recognize';
import { fillRange } from '../../../../furniture/domain/sketch/sketch-rules';
import type { InkLine } from './ink-frame';

/**
 * A line drawn on a piece, put in as the board it means. A line drawn across a space (or as a quick flick in its
 * middle) runs wall to wall across the spaces it crosses. A line begun on one wall and stopped clearly inside a space
 * becomes a partial board (a short shelf or partial upright), and a line drawn to meet the free end of a perpendicular
 * board snaps cleanly to form a flush corner joint. Drawing further along an existing partial board extends it.
 */
export type Placed =
  | { readonly kind: 'board'; readonly drawing: SketchDrawing; readonly panel: SketchPanel }
  /** Along a board that is there already (a side, the top, a shelf traced again). */
  | { readonly kind: 'there' }
  /** Not on the piece. */
  | { readonly kind: 'outside' }
  /** Too short to say which space it is across, or no room for a board there. */
  | { readonly kind: 'short' };

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** The least clear space left either side of a board put in by hand, cm. */
const LEAST_ROOM = 2;
/** Shortest partial upright placed by a single stroke, cm. */
const MIN_PARTIAL_UPRIGHT = 15;
/** Shortest partial shelf placed by a single stroke (open end held by back nails), cm. */
const MIN_PARTIAL_SHELF = Math.ceil(MIN_OPEN_SHELF);

export function placeBoard(drawing: SketchDrawing, line: InkLine, catchCm: number, seen: Recognition = recognize(drawing)): Placed {
  const box = seen.box, t = boardOf(drawing), { axis, at, lo, hi } = line, length = hi - lo;
  if (!seen.sketch || !box || length <= 0) return { kind: 'outside' };
  const near = Math.max(catchCm, t);
  // Mostly beside the piece, or clear of it: not a board of it.
  const [b0, b1, a0, a1] = axis === 'h' ? [box.x0, box.x1, box.y0, box.y1] : [box.y0, box.y1, box.x0, box.x1];
  if (overlap(lo, hi, b0, b1) < .5 * length || at < a0 - 2 * near || at > a1 + 2 * near) return { kind: 'outside' };
  // Along a board of its own direction: extend an interior partial board when the stroke runs well past a free end,
  // otherwise it is that board drawn again.
  const sameLine = drawing.panels.find(p => p.axis === axis && Math.abs(p.at - at) <= near && overlap(lo, hi, p.from, p.to) > 0);
  if (sameLine) {
    const extended = tryExtend(drawing, sameLine, line, catchCm, seen);
    if (extended) return extended;
    if (overlap(lo, hi, sameLine.from, sameLine.to) >= .5 * Math.min(length, sameLine.to - sameLine.from)) return { kind: 'there' };
  }
  // A stroke drawn to meet the free end of an existing perpendicular interior board forms a flush corner joint.
  const joined = tryJoinCorner(drawing, line, catchCm, seen);
  if (joined) return joined;
  // The spaces it runs in, and how much of each it covers.
  const span = (r: SketchRect) => axis === 'h' ? [r.x0, r.x1, r.y0, r.y1] as const : [r.y0, r.y1, r.x0, r.x1] as const;
  const crossed = seen.cells.map(c => { const [s0, s1, c0, c1] = span(c.rect); return { c, s0, s1, c0, c1, cover: overlap(lo, hi, s0, s1) / Math.max(1e-6, s1 - s0) }; })
    .filter(x => at > x.c0 && at < x.c1 && x.cover > 0);
  // On the frame's own boards (the top, a side, under the base): there already.
  if (!crossed.length) return { kind: 'there' };
  const most = crossed.reduce((best, x) => x.cover > best.cover ? x : best);
  const across = crossed.filter(x => x.cover >= .5), taken = across.length ? across : most.cover >= .3 ? [most] : [];
  // Deliberate partial board: anchored at one wall of a single space and stopping well short of the other.
  if (crossed.length === 1 || (!taken.length && crossed.length > 0)) {
    const partial = tryPartial(drawing, line, most, catchCm, seen);
    if (partial) return partial;
  }
  if (!taken.length) return { kind: 'short' };
  const from = Math.min(...taken.map(x => x.s0)), to = Math.max(...taken.map(x => x.s1));
  const c0 = Math.max(...taken.map(x => x.c0)), c1 = Math.min(...taken.map(x => x.c1));
  const room: [number, number] = [c0 + LEAST_ROOM + t / 2, c1 - LEAST_ROOM - t / 2];
  if (room[1] < room[0]) return { kind: 'short' };
  const placed = snapLineAt(drawing, axis, at, from, to, c0, c1, room, catchCm, t);
  const panel: SketchPanel = { id: panelId(), axis, at: placed, from: mm(from), to: mm(to) };
  return { kind: 'board', drawing: { ...drawing, panels: [...drawing.panels, panel], marks: splitMarks(drawing.marks, taken.map(x => x.c), axis, placed, t) }, panel };
}

/** Snap a board's centre line: middle of the space, aligned with a board beside it, or whole centimetres from `c0`. */
function snapLineAt(drawing: SketchDrawing, axis: 'h' | 'v', at: number, from: number, to: number, c0: number, c1: number,
  room: [number, number], catchCm: number, t: number): number {
  const middle = (c0 + c1) / 2;
  const lines: AlignTarget[] = drawing.panels.filter(p => p.axis === axis && (p.to <= from + 1e-6 || p.from >= to - 1e-6)).map(p => ({ v: p.at, label: 'line' }));
  // The middle catches from as near as any other line, however tall the space: drawn 7 cm off it, a shelf stays 7 cm off.
  const caught = Math.abs(at - middle) <= catchCm ? middle : resolveAlignment(at, lines, { tolerance: catchCm, within: room })?.v;
  return mm(Math.min(room[1], Math.max(room[0], caught ?? c0 + t / 2 + Math.round(at - c0 - t / 2))));
}

/** Snap an interior board's free end to a nearby perpendicular board face/line or whole centimetres from `origin`. */
function snapFreeEnd(drawing: SketchDrawing, axis: 'h' | 'v', raw: number, origin: number, lo: number, hi: number, catchCm: number, t: number): number {
  const targets: AlignTarget[] = [];
  for (const p of drawing.panels) {
    if (p.axis !== axis) targets.push({ v: p.at - t / 2, label: 'face' }, { v: p.at + t / 2, label: 'face' });
    else targets.push({ v: p.from, label: 'end', penalty: catchCm / 3 }, { v: p.to, label: 'end', penalty: catchCm / 3 });
  }
  const caught = resolveAlignment(raw, targets, { tolerance: catchCm, within: [lo, hi] })?.v;
  return mm(Math.min(hi, Math.max(lo, caught ?? origin + Math.round(raw - origin))));
}

/** A stroke anchored to one side of a space and stopping clearly inside it becomes a partial board instead of stretching
 * wall to wall or being refused as too short. */
function tryPartial(drawing: SketchDrawing, line: InkLine, cell: { s0: number; s1: number; c0: number; c1: number },
  catchCm: number, seen: Recognition): Placed | null {
  const t = boardOf(drawing), { axis, at, lo, hi } = line, { s0, s1, c0, c1 } = cell, span = s1 - s0;
  const minLen = axis === 'h' ? MIN_PARTIAL_SHELF : MIN_PARTIAL_UPRIGHT;
  const anchorReach = Math.max(2 * catchCm, .12 * span), clearGap = Math.max(3 * catchCm, .25 * span);
  const loNear = lo <= s0 + anchorReach, hiNear = hi >= s1 - anchorReach;
  if (loNear === hiNear) return null;
  const room: [number, number] = [c0 + LEAST_ROOM + t / 2, c1 - LEAST_ROOM - t / 2];
  if (room[1] < room[0]) return null;
  let from: number, to: number;
  if (loNear && s1 - hi >= clearGap && hi - s0 >= minLen) {
    from = mm(s0);
    to = snapFreeEnd(drawing, axis, hi, s0, s0 + minLen, s1 - LEAST_ROOM, catchCm, t);
  } else if (hiNear && lo - s0 >= clearGap && s1 - lo >= minLen) {
    to = mm(s1);
    from = snapFreeEnd(drawing, axis, lo, s1, s0 + LEAST_ROOM, s1 - minLen, catchCm, t);
  } else return null;
  const placed = snapLineAt(drawing, axis, at, from, to, c0, c1, room, catchCm, t);
  const panel: SketchPanel = { id: panelId(), axis, at: placed, from, to };
  if (clashes(drawing, panel, t)) return null;
  const candidate: SketchDrawing = { ...drawing, panels: [...drawing.panels, panel] };
  return validAddition(candidate, [panel.id], seen) ? { kind: 'board', drawing: candidate, panel } : null;
}

/** How far a board of a direction may run inside the piece: from the inner face of one wall to that of the other. */
function wallsOf(axis: 'h' | 'v', box: SketchRect, seen: Recognition, t: number): readonly [number, number] {
  return axis === 'h' ? [box.x0 + t, box.x1 - t] : [seen.cells.reduce((m, c) => Math.min(m, c.rect.y0), Infinity), box.y1 - t];
}

/** The free end of a board that an end of a line comes to, `d` from it. */
interface Hit { readonly p: SketchPanel; readonly end: 'from' | 'to'; readonly lineEnd: 'lo' | 'hi'; readonly d: number }
/** Where a board stands: its line and its ends. */
type Stand = Pick<SketchPanel, 'at' | 'from' | 'to'>;

/** A stroke drawn from a wall (or board) to meet the free end of an existing perpendicular interior board snaps into a
 * flush corner joint (vertical runs to the shelf's outer face, shelf butts into the vertical's face). */
function tryJoinCorner(drawing: SketchDrawing, line: InkLine, catchCm: number, seen: Recognition): Placed | null {
  const box = seen.box, t = boardOf(drawing), { axis } = line;
  if (!box) return null;
  const hit = nearestEnd(drawing.panels.filter(p => p.axis !== axis && seen.roles.get(p.id) === 'inner'), line, Math.max(2.5 * catchCm, 10));
  if (!hit) return null;
  // Determine the corner coordinates cleanly (flush butt joint, zero openEnds on the horizontal shelf).
  const other = otherEnd(drawing, line, hit, wallsOf(axis, box, seen, t), catchCm);
  const { at, from, to } = axis === 'v' ? uprightAtShelf(hit, other, wallsOf('h', box, seen, t), t) : shelfAtUpright(hit, other, t);
  if (to - from < t) return null;
  const panel: SketchPanel = { id: panelId(), axis, at, from, to };
  if (clashes(drawing, panel, t)) return null;
  const candidate: SketchDrawing = { ...drawing, panels: [...drawing.panels, panel] };
  return validAddition(candidate, [panel.id], seen) ? { kind: 'board', drawing: candidate, panel } : null;
}

/** The end of the boards `perp`, across the line, that an end of the line comes nearest to, within `reach`: the first of
 * those as near. */
function nearestEnd(perp: readonly SketchPanel[], { axis, at, lo, hi }: InkLine, reach: number): Hit | null {
  let best: Hit | null = null;
  for (const p of perp) {
    for (const end of ['from', 'to'] as const) {
      const px = p.axis === 'h' ? p[end] : p.at, py = p.axis === 'h' ? p.at : p[end];
      for (const lineEnd of ['lo', 'hi'] as const) {
        const v = lineEnd === 'lo' ? lo : hi;
        const lx = axis === 'h' ? v : at, ly = axis === 'h' ? at : v;
        const d = Math.hypot(lx - px, ly - py);
        if (d <= reach && (!best || d < best.d)) best = { p, end, lineEnd, d };
      }
    }
  }
  return best;
}

/** Where the line's other end stops: at the nearest perpendicular face it approaches (frame inner wall or existing board),
 * or where it was drawn to, inside the walls. */
function otherEnd(drawing: SketchDrawing, { axis, at, lo, hi }: InkLine, { p, lineEnd }: Hit, [wallLo, wallHi]: readonly [number, number], catchCm: number): number {
  const t = boardOf(drawing), otherRaw = lineEnd === 'lo' ? hi : lo;
  const faces = [wallLo, wallHi, ...drawing.panels.filter(o => o.axis !== axis && o.id !== p.id && o.from <= at + t && o.to >= at - t)
    .flatMap(o => [o.at - t / 2, o.at + t / 2])];
  const nearFace = faces.filter(f => lineEnd === 'lo' ? f > p.at + t : f < p.at - t)
    .sort((a, b) => Math.abs(a - otherRaw) - Math.abs(b - otherRaw))[0];
  return nearFace !== undefined && Math.abs(nearFace - otherRaw) <= Math.max(2.5 * catchCm, .25 * (hi - lo))
    ? mm(nearFace) : mm(Math.min(wallHi, Math.max(wallLo, otherRaw)));
}

/** Vertical meeting a horizontal shelf's end: place upright beside the shelf's end, running flush to its outer face. */
function uprightAtShelf({ p, end, lineEnd }: Hit, other: number, [inL, inR]: readonly [number, number], t: number): Stand {
  const beside = mm(end === 'to' ? p.to + t / 2 : p.from - t / 2);
  // No room beside it, right at a wall: over the shelf's end instead.
  const at = beside <= inL + LEAST_ROOM || beside >= inR - LEAST_ROOM ? mm(end === 'to' ? p.to - t / 2 : p.from + t / 2) : beside;
  const joinY = mm(lineEnd === 'hi' ? p.at + t / 2 : p.at - t / 2);
  return { at, ...runTo(joinY, other, lineEnd, t) };
}
/** Horizontal meeting a vertical upright's end: shelf flush with upright's end, butting cleanly into its face. */
function shelfAtUpright({ p, end, lineEnd }: Hit, other: number, t: number): Stand {
  const joinX = mm(lineEnd === 'hi' ? p.at - t / 2 : p.at + t / 2);
  return { at: mm(end === 'to' ? p.to - t / 2 : p.from + t / 2), ...runTo(joinX, other, lineEnd, t) };
}
/** The ends of a board from its joint to its other end, a board's thickness long at least. */
const runTo = (join: number, other: number, lineEnd: Hit['lineEnd'], t: number): Pick<SketchPanel, 'from' | 'to'> =>
  lineEnd === 'hi' ? { from: Math.min(other, join - t), to: join } : { from: join, to: Math.max(other, join + t) };

/** Extend an existing collinear interior board when the user draws past one of its free ends. */
function tryExtend(drawing: SketchDrawing, existing: SketchPanel, line: InkLine, catchCm: number, seen: Recognition): Placed | null {
  if (seen.roles.get(existing.id) !== 'inner' || !seen.box) return null;
  const t = boardOf(drawing), reach = Math.max(catchCm, 5), [wallLo, wallHi] = wallsOf(existing.axis, seen.box, seen, t);
  const extLo = line.lo < existing.from - reach && existing.from > wallLo + .5;
  const extHi = line.hi > existing.to + reach && existing.to < wallHi - .5;
  if (!extLo && !extHi) return null;
  const snapWall = (raw: number, side: 'lo' | 'hi') => {
    const faces = [wallLo, wallHi, ...drawing.panels.filter(o => o.axis !== existing.axis && o.from <= existing.at + t / 2 && o.to >= existing.at - t / 2)
      .flatMap(o => [o.at - t / 2, o.at + t / 2])];
    const target = faces.filter(f => side === 'lo' ? f < existing.from - t : f > existing.to + t)
      .sort((a, b) => Math.abs(a - raw) - Math.abs(b - raw))[0];
    if (target !== undefined && Math.abs(target - raw) <= Math.max(2.5 * catchCm, .2 * (wallHi - wallLo))) return mm(target);
    return mm(Math.min(wallHi, Math.max(wallLo, raw)));
  };
  const from = extLo ? snapWall(line.lo, 'lo') : existing.from;
  const to = extHi ? snapWall(line.hi, 'hi') : existing.to;
  if (from === existing.from && to === existing.to) return null;
  const nextPanel: SketchPanel = { ...existing, from, to };
  if (clashes({ ...drawing, panels: drawing.panels.filter(p => p.id !== existing.id) }, nextPanel, t)) return null;
  const candidate: SketchDrawing = { ...drawing, panels: drawing.panels.map(p => p.id === existing.id ? nextPanel : p) };
  return validAddition(candidate, [existing.id], seen) ? { kind: 'board', drawing: candidate, panel: nextPanel } : null;
}

const clashes = (drawing: SketchDrawing, panel: SketchPanel, t: number) =>
  drawing.panels.some(p => p.axis === panel.axis && Math.abs(p.at - panel.at) < t - 1e-6 && p.from < panel.to - 1e-6 && panel.from < p.to - 1e-6);

/** Whether every added panel is recognized as a valid interior board without introducing any new drawing problem. */
export function validAddition(candidate: SketchDrawing, addedIds: readonly string[], before: Recognition): boolean {
  const after = recognize(candidate);
  if (!after.sketch) return false;
  if (addedIds.some(id => after.roles.get(id) !== 'inner')) return false;
  return after.problems.length <= before.problems.length;
}

/** What a split space held stays with the larger part of it, as many shelves or drawers as still fit. */
function splitMarks(marks: readonly SketchMark[], cells: readonly { rect: SketchRect; cell: SketchCell }[],
  axis: 'h' | 'v', placed: number, t: number): readonly SketchMark[] {
  let out = marks;
  for (const c of cells) {
    if (c.cell.fill === 'empty' && c.cell.front === 'open') continue;
    const r = c.rect, parts: [SketchRect, SketchRect] = axis === 'h'
      ? [{ ...r, y1: placed - t / 2 }, { ...r, y0: placed + t / 2 }] : [{ ...r, x1: placed - t / 2 }, { ...r, x0: placed + t / 2 }];
    const size = (p: SketchRect) => (p.x1 - p.x0) * (p.y1 - p.y0), keep = size(parts[0]) >= size(parts[1]) ? parts[0] : parts[1];
    out = [...out.filter(m => !(m.x > r.x0 && m.x < r.x1 && m.y > r.y0 && m.y < r.y1)),
      { x: mm((keep.x0 + keep.x1) / 2), y: mm((keep.y0 + keep.y1) / 2), ...fitted(c.cell, keep.y1 - keep.y0, t) }];
  }
  return out;
}

/** What a space holds, in a space now `h` high: as many shelves or drawers as fit it, none when none do. */
function fitted(cell: SketchCell, h: number, t: number): Partial<SketchCell> {
  if (cell.fill !== 'shelves' && cell.fill !== 'drawers') return cell;
  const range = fillRange(cell.fill, h, t);
  if (!range) return { ...cell, fill: 'empty', count: undefined };
  return { ...cell, count: Math.min(range[1], Math.max(range[0], cell.count ?? range[0])) };
}
