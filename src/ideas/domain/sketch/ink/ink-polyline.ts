import { resolveAlignment, type AlignTarget } from '../../../../basics/domain/geometry/alignment';
import { mm } from '../../../../design/domain/sketch/sketch';
import { boardOf, panelId, type SketchDrawing, type SketchPanel } from '../sketch-panels';
import { recognize, type Recognition } from '../sketch-recognize';
import { placeBoard, validAddition } from './ink-boards';
import type { InkLine } from './ink-frame';
import type { InkShape } from './ink-shape';

/**
 * A multi-segment stroke drawn inside a piece (an L-corner, a U-bridge, a sideways niche, a Z-step, or a closed
 * rectangle pressed against existing walls/boards): preserves the user's drawn corners as flush butt joints instead of
 * stretching every leg wall-to-wall or dropping it as too short.
 */
export interface PolylinePlaced {
  readonly drawing: SketchDrawing;
  readonly panels: readonly string[];
  readonly said: string;
}

const LEAST_ROOM = 2;
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

interface RunSlot {
  readonly line: InkLine;
  readonly existing: SketchPanel | null;
  at: number;
  from: number;
  to: number;
}

export function placePolyline(drawing: SketchDrawing, shape: InkShape, lines: readonly InkLine[], finger: number,
  seen: Recognition = recognize(drawing)): PolylinePlaced | null {
  const box = seen.box, t = boardOf(drawing), catchCm = finger / 2, near = Math.max(finger, t);
  if (!seen.sketch || !box || lines.length < 2) return null;
  const inL = box.x0 + t, inR = box.x1 - t, inB = seen.cells.reduce((m, c) => Math.min(m, c.rect.y0), box.y0 + t), inT = box.y1 - t;
  // Classify each run: either tracing an existing board (an anchor!) or a new interior board.
  const slots: RunSlot[] = lines.map(line => {
    const len = line.hi - line.lo;
    const match = drawing.panels.find(p => p.axis === line.axis && Math.abs(p.at - line.at) <= near
      && overlap(line.lo, line.hi, p.from, p.to) >= .45 * Math.min(len, p.to - p.from)) ?? null;
    return { line, existing: match, at: match ? match.at : line.at, from: line.lo, to: line.hi };
  });
  const freshIndices = slots.flatMap((s, i) => s.existing ? [] : [i]);
  // A closed box floating inside a space (none of its edges along an existing board) is not anchored to anything.
  if (shape.closed && freshIndices.length === slots.length) return null;
  if (!freshIndices.length) return null;
  // A single new run (e.g. closing the fourth side of an existing bay) is placed as a single board.
  if (freshIndices.length === 1) {
    const placed = placeBoard(drawing, slots[freshIndices[0]!]!.line, catchCm, seen);
    if (placed.kind !== 'board') return null;
    return { drawing: placed.drawing, panels: [placed.panel.id], said: placed.panel.axis === 'h' ? 'Shelf' : 'Upright' };
  }
  // Snap each new run's centre line inside the interior, catching existing board lines and cell midpoints.
  for (const idx of freshIndices) {
    const s = slots[idx]!, { axis, at } = s.line;
    const [loLim, hiLim] = axis === 'h' ? [inB + LEAST_ROOM + t / 2, inT - LEAST_ROOM - t / 2] : [inL + LEAST_ROOM + t / 2, inR - LEAST_ROOM - t / 2];
    if (at < loLim - near || at > hiLim + near || hiLim < loLim) return null;
    const targets: AlignTarget[] = drawing.panels.filter(p => p.axis === axis).map(p => ({ v: p.at, label: 'line' }));
    const cell = seen.cells.find(c => {
      const [c0, c1, s0, s1] = axis === 'h' ? [c.rect.y0, c.rect.y1, c.rect.x0, c.rect.x1] : [c.rect.x0, c.rect.x1, c.rect.y0, c.rect.y1];
      return at > c0 && at < c1 && overlap(s.line.lo, s.line.hi, s0, s1) > 0;
    });
    const base = cell ? (axis === 'h' ? cell.rect.y0 : cell.rect.x0) : (axis === 'h' ? inB : inL);
    const mid = cell ? ((axis === 'h' ? cell.rect.y0 + cell.rect.y1 : cell.rect.x0 + cell.rect.x1) / 2) : null;
    const caught = mid !== null && Math.abs(at - mid) <= catchCm ? mid
      : resolveAlignment(at, targets, { tolerance: catchCm, within: [loLim, hiLim] })?.v;
    s.at = mm(Math.min(hiLim, Math.max(loLim, caught ?? base + t / 2 + Math.round(at - base - t / 2))));
  }
  // Track which ends of each fresh run meet a neighbouring run in the polyline.
  const n = slots.length, bound = slots.map(() => ({ lo: false, hi: false }));
  const connect = (i: number, j: number) => {
    const a = slots[i]!, b = slots[j]!;
    if (a.line.axis === b.line.axis) return;
    const h = a.line.axis === 'h' ? a : b, v = a.line.axis === 'v' ? a : b;
    const hi = a.line.axis === 'h' ? i : j, vi = a.line.axis === 'v' ? i : j;
    const hMid = (h.line.lo + h.line.hi) / 2, vMid = (v.line.lo + v.line.hi) / 2;
    const hOnLeft = hMid < v.at, vBelow = vMid < h.at;
    // Flush butt joint: vertical runs to the shelf's outer face, shelf stops at the vertical's inner face.
    if (!h.existing) {
      if (hOnLeft) { h.to = mm(v.at - t / 2); bound[hi]!.hi = true; }
      else { h.from = mm(v.at + t / 2); bound[hi]!.lo = true; }
    }
    if (!v.existing) {
      if (vBelow) { v.to = mm(h.at + (h.existing ? -t / 2 : t / 2)); bound[vi]!.hi = true; }
      else { v.from = mm(h.at + (h.existing ? t / 2 : -t / 2)); bound[vi]!.lo = true; }
    }
  };
  for (let i = 0; i < (shape.closed ? n : n - 1); i++) connect(i, (i + 1) % n);
  // Snap any free outer end to the nearest perpendicular wall or board face it approaches.
  const wallSnap = (s: RunSlot, raw: number, side: 'lo' | 'hi'): number => {
    const [wLo, wHi] = s.line.axis === 'h' ? [inL, inR] : [inB, inT];
    const faces = [wLo, wHi, ...drawing.panels.filter(p => p.axis !== s.line.axis && p.from <= s.at + finger && p.to >= s.at - finger)
      .flatMap(p => [p.at - t / 2, p.at + t / 2])];
    const best = faces.sort((a, b) => Math.abs(a - raw) - Math.abs(b - raw))[0];
    const snapReach = Math.max(2.5 * finger, .22 * (s.line.hi - s.line.lo));
    if (best !== undefined && Math.abs(best - raw) <= snapReach) return mm(best);
    const origin = side === 'lo' ? wLo : wHi;
    return mm(Math.min(wHi, Math.max(wLo, origin + Math.round(raw - origin))));
  };
  const added: SketchPanel[] = [];
  for (const idx of freshIndices) {
    const s = slots[idx]!;
    if (!bound[idx]!.lo) s.from = wallSnap(s, s.line.lo, 'lo');
    if (!bound[idx]!.hi) s.to = wallSnap(s, s.line.hi, 'hi');
    if (s.to - s.from < t) return null;
    const panel: SketchPanel = { id: panelId(), axis: s.line.axis, at: s.at, from: mm(s.from), to: mm(s.to) };
    if (drawing.panels.some(p => p.axis === panel.axis && Math.abs(p.at - panel.at) < t - 1e-6 && p.from < panel.to - 1e-6 && panel.from < p.to - 1e-6)) return null;
    added.push(panel);
  }
  const candidate: SketchDrawing = { ...drawing, panels: [...drawing.panels, ...added] };
  const ids = added.map(p => p.id);
  if (!validAddition(candidate, ids, seen)) return null;
  return { drawing: candidate, panels: ids, said: `${added.length} boards` };
}
