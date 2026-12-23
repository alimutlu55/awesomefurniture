import { openRooms } from '../../../furniture/domain/geometry/open-rooms';
import { horizontalDividerOrdinate } from '../../../furniture/domain/wardrobe/carcass';
import { mm, type SketchBoard, type SketchRect } from '../../../design/domain/sketch/sketch';
import type { SketchPanel } from './sketch-panels';

/**
 * Partial boards inside a space that do not split it wall-to-wall (L-corners, U-bridges, stepped shelves, T-junctions,
 * pinwheels, short cantilevered shelves, partial uprights). The Make engine builds any board that connects to the
 * carcass through a chain of perpendicular joints without overlapping another board; only truly floating, overlapping,
 * or too-short open-ended boards cannot be built.
 */
export interface InnerBoard {
  readonly panel: SketchPanel;
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

export interface CellBoardsResult {
  /** Valid partial boards in cell-local coordinates, ready for `SketchCell.boards`. */
  readonly boards: SketchBoard[];
  /** Panel ids accepted as valid interior boards in this cell. */
  readonly accepted: ReadonlySet<string>;
  /** Problems for panels in this cell that cannot be built as drawn. */
  readonly problems: readonly { readonly panel: string; readonly message: string }[];
  /** Maximal open rectangular sub-rooms around `boards`, in interior coordinates (empty when `boards` is empty). */
  readonly rooms: SketchRect[];
}

interface Segment {
  readonly panelId: string;
  readonly axis: 'h' | 'v';
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

const E = .15;
/** Shortest horizontal board with an unsupported open end (back nails need at least two, spaced every 15 cm). */
export const MIN_OPEN_SHELF = 15.1;

const boxOf = (s: Segment, t: number): SketchRect => s.axis === 'h'
  ? { x0: s.from, x1: s.to, y0: s.at - t / 2, y1: s.at + t / 2 }
  : { x0: s.at - t / 2, x1: s.at + t / 2, y0: s.from, y1: s.to };

const boxesOverlap = (a: SketchRect, b: SketchRect) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > E && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > E;

/** Whether a board's end touches the boundary of `rect`. */
const touchesWall = (s: Segment, rect: SketchRect) => s.axis === 'h'
  ? s.from <= rect.x0 + E || s.to >= rect.x1 - E
  : s.from <= rect.y0 + E || s.to >= rect.y1 - E;

/** Whether two perpendicular segments form a physical face-to-edge joint (as Make's `findJoints` joins them). */
function joined(a: Segment, b: Segment, t: number): boolean {
  if (a.axis === b.axis) return false;
  const h = a.axis === 'h' ? a : b, v = a.axis === 'v' ? a : b;
  const hb = boxOf(h, t), vb = boxOf(v, t), minOverlap = Math.min(.5, t * .5);
  const xOverlap = Math.min(hb.x1, vb.x1) - Math.max(hb.x0, vb.x0);
  const yOverlap = Math.min(hb.y1, vb.y1) - Math.max(hb.y0, vb.y0);
  // Upright end meeting shelf face (top or underside).
  if (xOverlap >= minOverlap && (Math.abs(vb.y1 - hb.y0) <= E || Math.abs(vb.y0 - hb.y1) <= E)) return true;
  // Shelf end meeting upright face (left or right).
  if (yOverlap >= minOverlap && (Math.abs(hb.x1 - vb.x0) <= E || Math.abs(hb.x0 - vb.x1) <= E)) return true;
  return false;
}

/** Whether a horizontal segment has an unsupported end along its own y-band (cabinet-boards.ts `openEnds`). */
function hasOpenEnd(h: Segment, all: readonly Segment[], rect: SketchRect, t: number): boolean {
  const hb = boxOf(h, t);
  const uprights = all.filter(s => s.axis === 'v' && s.from < hb.y1 - E && s.to > hb.y0 + E);
  const leftHeld = h.from <= rect.x0 + E || uprights.some(v => Math.abs(h.from - (v.at + t / 2)) <= E);
  const rightHeld = h.to >= rect.x1 - E || uprights.some(v => Math.abs(h.to - (v.at - t / 2)) <= E);
  return !leftHeld || !rightHeld;
}

/** Split any horizontal segment that strictly crosses a vertical segment into non-overlapping pieces either side of it,
 * and trim corner-only overlaps (t × t) into clean flush butt joints. */
function resolveCrossings(raw: readonly Segment[], t: number): Segment[] {
  const verticals = raw.filter(s => s.axis === 'v');
  let horizontals = raw.filter(s => s.axis === 'h');
  const trimmedV: Segment[] = verticals.map(v => ({ ...v }));
  const nextH: Segment[] = [];
  for (const h of horizontals) {
    let pieces: Segment[] = [h];
    for (let vi = 0; vi < trimmedV.length; vi++) {
      const v = trimmedV[vi]!;
      pieces = pieces.flatMap(p => {
        if (!boxesOverlap(boxOf(p, t), boxOf(v, t))) return [p];
        const left = p.from < v.at - t / 2 - E, right = p.to > v.at + t / 2 + E;
        const below = v.from < p.at - t / 2 - E, above = v.to > p.at + t / 2 + E;
        // Strict cross (+): cut the horizontal board into two pieces meeting the upright's faces.
        if (left && right && below && above) {
          return [
            { ...p, to: mm(v.at - t / 2) },
            { ...p, from: mm(v.at + t / 2) },
          ];
        }
        // T or L overlap where one end protrudes into the other board's thickness: butt cleanly against its face.
        if (left && !right) return [{ ...p, to: mm(v.at - t / 2) }];
        if (right && !left) return [{ ...p, from: mm(v.at + t / 2) }];
        if (below && !above) { trimmedV[vi] = { ...v, to: mm(p.at - t / 2) }; return [p]; }
        if (above && !below) { trimmedV[vi] = { ...v, from: mm(p.at + t / 2) }; return [p]; }
        return [p];
      });
    }
    nextH.push(...pieces.filter(p => p.to - p.from >= t - 1e-6));
  }
  horizontals = nextH;
  // Preserve original order by panel appearance.
  const byPanel = new Map<string, Segment[]>();
  for (const s of [...trimmedV, ...horizontals]) {
    const list = byPanel.get(s.panelId) ?? [];
    list.push(s);
    byPanel.set(s.panelId, list);
  }
  const seen = new Set<string>(), ordered: Segment[] = [];
  for (const r of raw) {
    if (seen.has(r.panelId)) continue;
    seen.add(r.panelId);
    ordered.push(...(byPanel.get(r.panelId) ?? []));
  }
  return ordered;
}

/** Resolve all partial boards inside a leaf cell `rect`. */
export function resolveCellBoards(rect: SketchRect, boards: readonly InnerBoard[], t: number): CellBoardsResult {
  const clipped: Segment[] = [];
  for (const b of boards) {
    if (b.panel.axis === 'h') {
      if (b.at <= rect.y0 + t / 2 || b.at >= rect.y1 - t / 2) continue;
      const from = mm(Math.max(b.from, rect.x0)), to = mm(Math.min(b.to, rect.x1));
      if (to - from < t - 1e-6) continue;
      clipped.push({ panelId: b.panel.id, axis: 'h', at: mm(b.at), from, to });
    } else {
      if (b.at <= rect.x0 + t / 2 || b.at >= rect.x1 - t / 2) continue;
      const from = mm(Math.max(b.from, rect.y0)), to = mm(Math.min(b.to, rect.y1));
      if (to - from < t - 1e-6) continue;
      clipped.push({ panelId: b.panel.id, axis: 'v', at: mm(b.at), from, to });
    }
  }
  if (!clipped.length) return { boards: [], accepted: new Set(), problems: [], rooms: [] };
  const segments = resolveCrossings(clipped, t);
  // Reject parallel overlaps (two boards on the same axis occupying the same thickness band).
  const clashing = new Set<number>();
  for (let i = 0; i < segments.length; i++) {
    const a = boxOf(segments[i]!, t);
    for (let j = i + 1; j < segments.length; j++) {
      if (boxesOverlap(a, boxOf(segments[j]!, t))) { clashing.add(i); clashing.add(j); }
    }
  }
  // BFS structural support from cell boundaries through perpendicular face-to-edge joints.
  const held = new Set<number>(), queue: number[] = [];
  segments.forEach((s, i) => {
    if (!clashing.has(i) && touchesWall(s, rect)) { held.add(i); queue.push(i); }
  });
  for (let q = 0; q < queue.length; q++) {
    const cur = segments[queue[q]!]!;
    segments.forEach((other, j) => {
      if (!held.has(j) && !clashing.has(j) && joined(cur, other, t)) { held.add(j); queue.push(j); }
    });
  }
  const acceptedSegs: Segment[] = [], accepted = new Set<string>(), problems: { panel: string; message: string }[] = [];
  const reported = new Set<string>();
  const fail = (panel: string, message: string) => { if (!reported.has(panel)) { reported.add(panel); problems.push({ panel, message }); } };
  const goodPool = segments.filter((_, i) => held.has(i));
  segments.forEach((s, i) => {
    if (clashing.has(i)) { fail(s.panelId, 'Two boards overlap here: move one of them.'); return; }
    if (!held.has(i)) { fail(s.panelId, 'This board stops short: drag its end to the board it meets.'); return; }
    if (s.axis === 'h' && hasOpenEnd(s, goodPool, rect, t) && s.to - s.from < MIN_OPEN_SHELF - 1e-6) {
      fail(s.panelId, 'A short shelf with an open end needs to be at least 16 cm long, or meet an upright.');
      return;
    }
    acceptedSegs.push(s);
    accepted.add(s.panelId);
  });
  // If any segment of a split panel failed, don't emit half of it as accepted.
  const finalSegs = acceptedSegs.filter(s => !reported.has(s.panelId));
  for (const id of reported) accepted.delete(id);
  const localBoards: SketchBoard[] = finalSegs.map(s => s.axis === 'h'
    ? { orientation: 'horizontal', x0: mm(s.from - rect.x0), x1: mm(s.to - rect.x0), y: mm(horizontalDividerOrdinate(s.at - t / 2) - rect.y0) }
    : { orientation: 'vertical', x: mm(s.at - rect.x0), y0: mm(s.from - rect.y0), y1: mm(s.to - rect.y0) });
  const rooms = finalSegs.length
    ? openRooms(rect, finalSegs.map(s => boxOf(s, t))).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
    : [];
  return { boards: localBoards, accepted, problems, rooms };
}

/** Tidy interior L-corners so two perpendicular boards meeting near a corner form a flush butt joint (no corner notch or
 * tiny t × t overlap): the upright runs to the shelf's outer face and the shelf butts cleanly into the upright's face. */
export function tidyInteriorCorners(panels: readonly SketchPanel[], frameIds: ReadonlySet<string>, t: number): SketchPanel[] {
  const out = panels.map(p => ({ ...p }));
  const eps = .2;
  for (let i = 0; i < out.length; i++) {
    if (out[i]!.axis !== 'h' || frameIds.has(out[i]!.id)) continue;
    for (let j = 0; j < out.length; j++) {
      const h = out[i]!, v = out[j]!;
      if (v.axis !== 'v' || frameIds.has(v.id)) continue;
      // Check if an end of h meets an end of v in a corner notch (both stopped at each other's inner face)
      // or a corner-only overlap (both ran past each other's inner face to the outer face).
      const hRightAtInner = Math.abs(h.to - (v.at - t / 2)) <= eps;
      const hLeftAtInner = Math.abs(h.from - (v.at + t / 2)) <= eps;
      const hRightAtMid = Math.abs(h.to - v.at) <= eps;
      const hLeftAtMid = Math.abs(h.from - v.at) <= eps;
      const hRightAtOuter = Math.abs(h.to - (v.at + t / 2)) <= eps;
      const hLeftAtOuter = Math.abs(h.from - (v.at - t / 2)) <= eps;
      const vTopAtInner = Math.abs(v.to - (h.at - t / 2)) <= eps;
      const vBotAtInner = Math.abs(v.from - (h.at + t / 2)) <= eps;
      const vTopAtMid = Math.abs(v.to - h.at) <= eps;
      const vBotAtMid = Math.abs(v.from - h.at) <= eps;
      const vTopAtOuter = Math.abs(v.to - (h.at + t / 2)) <= eps;
      const vBotAtOuter = Math.abs(v.from - (h.at - t / 2)) <= eps;
      // Corner notch (inner + inner) or an end stopping on the other's centre line: close cleanly with upright running flush to shelf's outer face.
      if ((hRightAtInner || hRightAtMid) && (vTopAtInner || vTopAtMid)) { out[i] = { ...h, to: mm(v.at - t / 2) }; out[j] = { ...v, to: mm(h.at + t / 2) }; }
      else if ((hLeftAtInner || hLeftAtMid) && (vTopAtInner || vTopAtMid)) { out[i] = { ...h, from: mm(v.at + t / 2) }; out[j] = { ...v, to: mm(h.at + t / 2) }; }
      else if ((hRightAtInner || hRightAtMid) && (vBotAtInner || vBotAtMid)) { out[i] = { ...h, to: mm(v.at - t / 2) }; out[j] = { ...v, from: mm(h.at - t / 2) }; }
      else if ((hLeftAtInner || hLeftAtMid) && (vBotAtInner || vBotAtMid)) { out[i] = { ...h, from: mm(v.at + t / 2) }; out[j] = { ...v, from: mm(h.at - t / 2) }; }
      // Corner t × t overlap (outer + outer): trim shelf back to upright's inner face.
      else if (hRightAtOuter && (vTopAtOuter || vBotAtOuter)) { out[i] = { ...h, to: mm(v.at - t / 2) }; }
      else if (hLeftAtOuter && (vTopAtOuter || vBotAtOuter)) { out[i] = { ...h, from: mm(v.at + t / 2) }; }
    }
  }
  return out;
}
