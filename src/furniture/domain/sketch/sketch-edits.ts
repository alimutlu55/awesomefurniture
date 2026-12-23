import { layoutSketch, sketchInterior } from './sketch-layout';
import { SKETCH_BOARD, isSplit, mm, type Sketch, type SketchBoard, type SketchCell, type SketchNode, type SketchRect, type SketchRoom } from '../../../design/domain/sketch/sketch';
import { DEFAULT_PLINTH_CM } from '../wardrobe/plinth-values';
import { horizontalDividerOrdinate, horizontalDividerUnderside } from '../wardrobe/carcass';
import { SKETCH_FRAME, SKETCH_MIN_GAP, fillRange } from './sketch-rules';

/**
 * Edits to a whole sketch (the sheet draws boards one by one in sketch-panels.ts). Each returns the new sketch, or why it
 * cannot be made; nothing is changed in place. Boards land on whole millimetres and never overlap.
 */
export type SketchEdit = { ok: true; sketch: Sketch } | { ok: false; message: string };

const ok = (sketch: Sketch): SketchEdit => ({ ok: true, sketch });
const no = (message: string): SketchEdit => ({ ok: false, message });

/** A count that still fits after a space changes height. */
function refit(cell: SketchCell, h: number, shelfThickness = SKETCH_BOARD): SketchCell {
  if (cell.count === undefined) return cell;
  const range = fillRange(cell.fill, h, shelfThickness);
  return range ? { ...cell, count: Math.min(range[1], Math.max(range[0], cell.count)) } : { ...cell, fill: 'empty', count: undefined };
}

function scaleBoard(b: SketchBoard, sx: number, sy: number, t: number): SketchBoard {
  if (b.orientation === 'horizontal') {
    const cy = (horizontalDividerUnderside(b.y ?? 0) + t / 2) * sy;
    return { ...b, ...(b.x0 !== undefined ? { x0: mm(b.x0 * sx) } : {}), ...(b.x1 !== undefined ? { x1: mm(b.x1 * sx) } : {}),
      ...(b.y !== undefined ? { y: mm(horizontalDividerOrdinate(cy - t / 2)) } : {}) };
  }
  return { ...b, ...(b.x !== undefined ? { x: mm(b.x * sx) } : {}), ...(b.y0 !== undefined ? { y0: mm(b.y0 * sy) } : {}),
    ...(b.y1 !== undefined ? { y1: mm(b.y1 * sy) } : {}), ...(b.want !== undefined ? { want: mm(b.want * sy) } : {}) };
}

function scaleRoom(r: SketchRoom, sx: number, sy: number, shelfThickness: number): SketchRoom {
  const rect: SketchRect = { x0: mm(r.rect.x0 * sx), x1: mm(r.rect.x1 * sx), y0: mm(r.rect.y0 * sy), y1: mm(r.rect.y1 * sy) };
  if (r.count === undefined) return { ...r, rect };
  const range = fillRange(r.fill, rect.y1 - rect.y0, shelfThickness);
  return range ? { ...r, rect, count: Math.min(range[1], Math.max(range[0], r.count)) } : { ...r, rect, fill: 'empty', count: undefined };
}

/** The frame at a new outer size: every board keeps its place in proportion, on whole millimetres. Refused when a
 * space would get smaller than one that takes a shelf. */
export function resizeFrame(s: Sketch, size: Partial<Pick<Sketch, 'w' | 'h' | 'd'>>, thickness = SKETCH_BOARD, shelfThickness = thickness,
  plinth = DEFAULT_PLINTH_CM): SketchEdit {
  const next = { ...s, ...Object.fromEntries(Object.entries(size).map(([k, v]) => [k, mm(v)])) } as Sketch;
  for (const key of ['w', 'h', 'd'] as const) {
    const [lo, hi] = SKETCH_FRAME[key];
    if (next[key] < lo || next[key] > hi) return no(`The ${{ w: 'width', h: 'height', d: 'depth' }[key]} must be ${lo}–${hi} cm.`);
  }
  const was = sketchInterior(s, thickness, plinth), now = sketchInterior(next, thickness, plinth), sx = now.W / was.W, sy = now.H / was.H;
  const scale = (node: SketchNode): SketchNode => {
    if (isSplit(node)) return { ...node, at: mm(node.at * (node.axis === 'v' ? sx : sy)), a: scale(node.a), b: scale(node.b) };
    if (!node.boards?.length && !node.rooms?.length) return node;
    return {
      ...node,
      ...(node.boards?.length ? { boards: node.boards.map(b => scaleBoard(b, sx, sy, shelfThickness)) } : {}),
      ...(node.rooms?.length ? { rooms: node.rooms.map(r => scaleRoom(r, sx, sy, shelfThickness)) } : {}),
    };
  };
  const scaled = { ...next, root: scale(s.root) };
  const overlap = layoutSketch(scaled, thickness, shelfThickness, plinth).cells.find(c => c.rect.x1 - c.rect.x0 < SKETCH_MIN_GAP - 1e-6 || c.rect.y1 - c.rect.y0 < SKETCH_MIN_GAP - 1e-6);
  if (overlap) return no('At that size two boards would overlap: take one out first.');
  // Counts follow the new heights.
  const recount = (node: SketchNode, rect: SketchRect): SketchNode => {
    if (!isSplit(node)) return refit(node, rect.y1 - rect.y0, shelfThickness);
    const t = (node.axis === 'h' ? shelfThickness : thickness) / 2, [a, b] = node.axis === 'v'
      ? [{ ...rect, x1: node.at - t }, { ...rect, x0: node.at + t }] : [{ ...rect, y1: node.at - t }, { ...rect, y0: node.at + t }];
    return { ...node, a: recount(node.a, a), b: recount(node.b, b) };
  };
  return ok({ ...scaled, root: recount(scaled.root, { x0: 0, x1: now.W, y0: 0, y1: now.H }) });
}
