import { resolveAlignment, type AlignTarget } from '../../geometry/alignment';
import { mm, type SketchCell, type SketchRect } from '../sketch';
import { boardOf, panelId, type SketchDrawing, type SketchMark, type SketchPanel } from '../sketch-panels';
import { recognize, type Recognition } from '../sketch-recognize';
import { fillRange } from '../sketch-rules';
import type { InkLine } from './ink-frame';

/**
 * A line drawn on a piece, put in as the board it means (docs/sketch.md#drawing-freely). A piece's inside is spaces, each
 * a rectangle; a board in it always runs right across the spaces it is drawn in, from the board it starts at to the board
 * it ends at. So a line is read by the spaces it crosses: it becomes a board across every space it covers at least half
 * of (or the one it covers most of, when it is drawn short), its ends on those spaces' faces, however far short or past
 * them the hand went. It can never be a board that stops in mid air. Its place catches the middle of the space and the
 * lines of the boards beside it, and otherwise is where it was drawn, at a whole centimetre from the board before it.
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

export function placeBoard(drawing: SketchDrawing, line: InkLine, catchCm: number, seen: Recognition = recognize(drawing)): Placed {
  const box = seen.box, t = boardOf(drawing), { axis, at, lo, hi } = line, length = hi - lo;
  if (!seen.sketch || !box || length <= 0) return { kind: 'outside' };
  const near = Math.max(catchCm, t);
  // Mostly beside the piece, or clear of it: not a board of it.
  const [b0, b1, a0, a1] = axis === 'h' ? [box.x0, box.x1, box.y0, box.y1] : [box.y0, box.y1, box.x0, box.x1];
  if (overlap(lo, hi, b0, b1) < .5 * length || at < a0 - 2 * near || at > a1 + 2 * near) return { kind: 'outside' };
  // Along a board of its own direction: that board, drawn again.
  if (drawing.panels.some(p => p.axis === axis && Math.abs(p.at - at) <= near && overlap(lo, hi, p.from, p.to) >= .5 * Math.min(length, p.to - p.from))) return { kind: 'there' };
  // The spaces it runs in, and how much of each it covers.
  const span = (r: SketchRect) => axis === 'h' ? [r.x0, r.x1, r.y0, r.y1] as const : [r.y0, r.y1, r.x0, r.x1] as const;
  const crossed = seen.cells.map(c => { const [s0, s1, c0, c1] = span(c.rect); return { c, s0, s1, c0, c1, cover: overlap(lo, hi, s0, s1) / Math.max(1e-6, s1 - s0) }; })
    .filter(x => at > x.c0 && at < x.c1 && x.cover > 0);
  // On the frame's own boards (the top, a side, under the base): there already.
  if (!crossed.length) return { kind: 'there' };
  const most = crossed.reduce((best, x) => x.cover > best.cover ? x : best);
  const across = crossed.filter(x => x.cover >= .5), taken = across.length ? across : most.cover >= .3 ? [most] : [];
  if (!taken.length) return { kind: 'short' };
  const from = Math.min(...taken.map(x => x.s0)), to = Math.max(...taken.map(x => x.s1));
  const c0 = Math.max(...taken.map(x => x.c0)), c1 = Math.min(...taken.map(x => x.c1));
  const room: [number, number] = [c0 + LEAST_ROOM + t / 2, c1 - LEAST_ROOM - t / 2];
  if (room[1] < room[0]) return { kind: 'short' };
  // Its place: the middle of the space when drawn about there, the line of a board beside it, else where it was drawn, a
  // whole centimetre from the board before it.
  const middle = (c0 + c1) / 2, lines: AlignTarget[] = drawing.panels.filter(p => p.axis === axis && (p.to <= from + 1e-6 || p.from >= to - 1e-6)).map(p => ({ v: p.at, label: 'line' }));
  const caught = Math.abs(at - middle) <= Math.max(catchCm, .04 * (c1 - c0)) ? middle : resolveAlignment(at, lines, { tolerance: catchCm, within: room })?.v;
  const placed = mm(Math.min(room[1], Math.max(room[0], caught ?? c0 + t / 2 + Math.round(at - c0 - t / 2))));
  const panel: SketchPanel = { id: panelId(), axis, at: placed, from: mm(from), to: mm(to) };
  // What a space held stays with the larger part of it, as many shelves or drawers as still fit.
  let marks: readonly SketchMark[] = drawing.marks;
  for (const { c } of taken) {
    if (c.cell.fill === 'empty' && c.cell.front === 'open') continue;
    const r = c.rect, parts: [SketchRect, SketchRect] = axis === 'h' ? [{ ...r, y1: placed - t / 2 }, { ...r, y0: placed + t / 2 }] : [{ ...r, x1: placed - t / 2 }, { ...r, x0: placed + t / 2 }];
    const size = (p: SketchRect) => (p.x1 - p.x0) * (p.y1 - p.y0), keep = size(parts[0]) >= size(parts[1]) ? parts[0] : parts[1];
    marks = [...marks.filter(m => !(m.x > r.x0 && m.x < r.x1 && m.y > r.y0 && m.y < r.y1)), { x: mm((keep.x0 + keep.x1) / 2), y: mm((keep.y0 + keep.y1) / 2), ...fitted(c.cell, keep.y1 - keep.y0, t) }];
  }
  return { kind: 'board', drawing: { ...drawing, panels: [...drawing.panels, panel], marks }, panel };
}

/** What a space holds, in a space now `h` high: as many shelves or drawers as fit it, none when none do. */
function fitted(cell: SketchCell, h: number, t: number): Partial<SketchCell> {
  if (cell.fill !== 'shelves' && cell.fill !== 'drawers') return cell;
  const range = fillRange(cell.fill, h, t);
  if (!range) return { ...cell, fill: 'empty', count: undefined };
  return { ...cell, count: Math.min(range[1], Math.max(range[0], cell.count ?? range[0])) };
}
