import type { EditorDesign } from '../wardrobe/editor-design';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { mm, sketchGeometry, type Sketch, type SketchCell, type SketchItem, type SketchRect } from './sketch';
import { boardOf, markSpace, type SketchDrawing } from './sketch-panels';
import { recognize, type RecognizedCell } from './sketch-recognize';
import { defaultCount, fillRange, railKind, type SketchProblem } from './sketch-rules';

/**
 * Moving selected contents in Sketch: dragging a selected space's fill (hanging rail, drawers, shelves, or kept
 * fittings) into another space moves or swaps it there, and dragging a hanging rail or kept fitting vertically inside
 * its own space repositions it instead of leaving it pinned to one spot.
 */
export type MoveFillResult =
  | { readonly ok: true; readonly drawing: SketchDrawing; readonly targetPath: string }
  | { readonly ok: false; readonly message: string };

type CheckSketch = (sketch: Sketch) => { readonly design: EditorDesign; readonly problems: readonly SketchProblem[] };

const EMPTY_FILL: Partial<SketchCell> = { fill: 'empty', count: undefined, items: undefined, boards: undefined };

/** The fill-only fields of a space (doors and partial boards stay on their bay). */
function fillPatchFor(cell: SketchCell, targetRoom: SketchRect, t: number): Partial<SketchCell> | { readonly error: string } {
  if (cell.fill === 'empty') return EMPTY_FILL;
  const h = targetRoom.y1 - targetRoom.y0, w = targetRoom.x1 - targetRoom.x0;
  if (cell.fill === 'shelves' || cell.fill === 'drawers') {
    const range = fillRange(cell.fill, h, t);
    if (!range) return { error: `This space is too low for ${cell.fill}.` };
    const count = Math.min(range[1], Math.max(range[0], cell.count ?? defaultCount(cell.fill, h, t) ?? range[0]));
    return { fill: cell.fill, count, items: undefined };
  }
  if (cell.fill === 'rail') return { fill: 'rail', count: undefined, items: undefined };
  // Kept fittings: clamp each item's width and vertical reach to the destination space.
  const items: SketchItem[] = (cell.items ?? []).map(it => {
    const nextW = it.w !== undefined ? Math.min(it.w, mm(w)) : undefined;
    const nextX = it.x !== undefined ? Math.min(Math.max(0, it.x), mm(w - (nextW ?? w))) : undefined;
    const nextY = Math.min(Math.max(0, it.y), Math.max(0, mm(h - it.h)));
    return { ...it, y: nextY, ...(nextW !== undefined && nextW < w - .05 ? { w: nextW } : { w: undefined }), ...(nextX !== undefined && nextW !== undefined && nextW < w - .05 ? { x: nextX } : { x: undefined }) };
  });
  return items.length ? { fill: 'fittings', count: undefined, items } : EMPTY_FILL;
}

/** Which kept item inside `cell` lies under world point `p` (or the last item when only one exists). */
export function itemIndexAt(cell: RecognizedCell, p: { x: number; y: number }): number {
  const items = cell.cell.items ?? [];
  if (!items.length) return -1;
  const lx = p.x - cell.room.x0, ly = p.y - cell.room.y0, rw = cell.room.x1 - cell.room.x0;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]!, x0 = it.x ?? 0, x1 = it.w === undefined ? rw : x0 + it.w;
    if (lx >= x0 && lx <= x1 && ly >= it.y && ly <= it.y + it.h) return i;
  }
  return items.length === 1 ? 0 : -1;
}

/** Move a space's contents into `target` (swapping when `target` also holds something), checked against the piece's rules. */
export function moveCellFill(drawing: SketchDrawing, source: RecognizedCell, target: RecognizedCell, check: CheckSketch): MoveFillResult {
  if (source.path === target.path || source.cell.fill === 'empty') return { ok: false, message: '' };
  const t = boardOf(drawing);
  const toTarget = fillPatchFor(source.cell, target.room, t);
  if ('error' in toTarget) return { ok: false, message: toTarget.error };
  const swap = target.cell.fill !== 'empty';
  const toSource = swap ? fillPatchFor(target.cell, source.room, t) : EMPTY_FILL;
  const backPatch = 'error' in toSource ? EMPTY_FILL : toSource;
  let next = markSpace(drawing, target.rect, toTarget);
  next = markSpace(next, source.rect, backPatch);
  const seen = recognize(next);
  if (!seen.sketch) return { ok: false, message: 'Could not move into that space.' };
  const landed = seen.cells.find(c => Math.abs(c.rect.x0 - target.rect.x0) < .1 && Math.abs(c.rect.y0 - target.rect.y0) < .1);
  if (!landed) return { ok: false, message: 'Could not move into that space.' };
  const probs = check(seen.sketch).problems;
  const bad = probs.find(p => p.path === landed.path && !/leaf/.test(p.message));
  if (bad) return { ok: false, message: bad.message };
  if (swap && !('error' in toSource)) {
    const srcCell = seen.cells.find(c => Math.abs(c.rect.x0 - source.rect.x0) < .1 && Math.abs(c.rect.y0 - source.rect.y0) < .1);
    if (srcCell && probs.some(p => p.path === srcCell.path && !/leaf/.test(p.message))) {
      // Destination's old contents did not fit back in source; leave source empty instead of failing the move.
      next = markSpace(markSpace(drawing, target.rect, toTarget), source.rect, EMPTY_FILL);
    }
  }
  return { ok: true, drawing: next, targetPath: landed.path };
}

/** Reposition a kept fitting or hanging rail inside its own space by `(dx, dy)` centimetres. */
export function repositionCellFill(drawing: SketchDrawing, cell: RecognizedCell, design: EditorDesign,
  offersFitting: OffersFitting, dx: number, dy: number, itemIndex: number): SketchDrawing {
  const room = cell.room, rw = mm(room.x1 - room.x0), rh = mm(room.y1 - room.y0);
  if (cell.cell.fill === 'rail') {
    const kind = railKind(design, room, offersFitting);
    if (!kind) return drawing;
    const rules = sketchGeometry(design), minH = rules.effectiveMin(kind), maxH = Math.min(rh, rules.effectiveMax(kind));
    // Dragging a full-height Hanging rail down lowers its height (and rod) within its allowed range; dragging down further
    // slides it to any vertical position in the space.
    const wantTop = Math.min(rh, Math.max(minH, Math.round(rh + dy)));
    const h = mm(Math.min(maxH, Math.max(minH, wantTop)));
    const y = mm(Math.max(0, Math.min(rh - h, Math.round(wantTop - h))));
    if (y === 0 && Math.abs(h - rh) < .5) return drawing;
    const added: SketchItem = { ...(rules.newItem(kind, h) as SketchItem), y };
    return markSpace(drawing, cell.rect, { fill: 'fittings', count: undefined, items: [added] });
  }
  if (cell.cell.fill !== 'fittings' || !cell.cell.items?.length) return drawing;
  const idx = itemIndex >= 0 && itemIndex < cell.cell.items.length ? itemIndex : 0;
  const it = cell.cell.items[idx]!;
  const w = it.w ?? rw, x0 = it.x ?? 0;
  const nextY = mm(Math.max(0, Math.min(rh - it.h, Math.round(it.y + dy))));
  const nextX = w < rw - .05 ? mm(Math.max(0, Math.min(rw - w, Math.round(x0 + dx)))) : undefined;
  const moved: SketchItem = { ...it, y: nextY, ...(nextX !== undefined ? { x: nextX } : {}) };
  // Never overlap another kept fitting in the same space.
  const overlaps = cell.cell.items.some((o, k) => {
    if (k === idx) return false;
    const ox0 = o.x ?? 0, ox1 = o.w === undefined ? rw : ox0 + o.w;
    const mx0 = moved.x ?? 0, mx1 = moved.w === undefined ? rw : mx0 + moved.w;
    return mx0 < ox1 - .05 && ox0 < mx1 - .05 && moved.y < o.y + o.h - .05 && o.y < moved.y + moved.h - .05;
  });
  if (overlaps) return drawing;
  const items = cell.cell.items.map((o, k) => k === idx ? moved : o);
  return markSpace(drawing, cell.rect, { fill: 'fittings', count: undefined, items });
}
