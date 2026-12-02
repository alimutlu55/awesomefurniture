import { SKETCH_BOARD, cellAt, isSplit, layoutSketch, mm, nodeAt, replaceAt, sketchInterior, type Sketch, type SketchAxis, type SketchCell,
  type SketchFill, type SketchFront, type SketchNode, type SketchPath, type SketchRect } from './sketch';
import { SKETCH_FRAME, SKETCH_MIN_SPACE, defaultCount, fillRange } from './sketch-rules';

/**
 * Edits to a sketch, as the sketch sheet makes them. Each returns the new sketch, or why it cannot be made; nothing is
 * changed in place. Boards land on whole millimetres and never leave a space smaller than one that takes a shelf.
 */
export type SketchEdit = { ok: true; sketch: Sketch } | { ok: false; message: string };

const ok = (sketch: Sketch): SketchEdit => ({ ok: true, sketch });
const no = (message: string): SketchEdit => ({ ok: false, message });
const least = (axis: SketchAxis) => axis === 'v' ? SKETCH_MIN_SPACE.w : SKETCH_MIN_SPACE.h;
const span = (r: SketchRect, axis: SketchAxis): [number, number] => axis === 'v' ? [r.x0, r.x1] : [r.y0, r.y1];

/** Where a board may stand in a space: far enough from both sides to leave a space that takes a shelf each side. */
export function boardRange(rect: SketchRect, axis: SketchAxis): [number, number] | null {
  const [lo, hi] = span(rect, axis), t = SKETCH_BOARD / 2, m = least(axis);
  const a = Math.ceil((lo + m + t) * 10 - 1e-6) / 10, b = Math.floor((hi - m - t) * 10 + 1e-6) / 10;
  return a <= b ? [a, b] : null;
}

/** A board across the space under (x, y), upright or flat, its centre line at `at` (else through the point). Both new
 * spaces keep how the space closed; what it held stays below or to the left. */
export function addBoard(s: Sketch, x: number, y: number, axis: SketchAxis, at = axis === 'v' ? x : y): SketchEdit {
  const hit = cellAt(s, x, y);
  if (!hit) return no('Draw a board inside a space, not on another board.');
  const range = boardRange(hit.rect, axis);
  if (!range) return no(`This space is too ${axis === 'v' ? 'narrow' : 'low'} for another board: each side needs ${least(axis)} cm.`);
  const pos = mm(Math.min(range[1], Math.max(range[0], at)));
  const { fill, count, ...front } = hit.cell, kept: SketchCell = { ...front, fill: 'empty' };
  const below: SketchCell = fill === 'empty' ? kept : { ...kept, fill, ...(count !== undefined ? { count } : {}) };
  const split: SketchNode = { axis, at: pos, a: refit(below, axis === 'h' ? pos - hit.rect.y0 - SKETCH_BOARD / 2 : hit.rect.y1 - hit.rect.y0), b: kept };
  return ok({ ...s, root: replaceAt(s.root, hit.path, split) });
}

/** A count that still fits after a space changes height. */
function refit(cell: SketchCell, h: number): SketchCell {
  if (cell.count === undefined) return cell;
  const range = fillRange(cell.fill, h);
  return range ? { ...cell, count: Math.min(range[1], Math.max(range[0], cell.count)) } : { ...cell, fill: 'empty', count: undefined };
}

/** How far the board at `path` can move: up to the boards nearest it on either side, a least space away. */
export function moveRange(s: Sketch, path: SketchPath): [number, number] | null {
  const split = nodeAt(s.root, path);
  if (!split || !isSplit(split)) return null;
  const t = SKETCH_BOARD / 2, m = least(split.axis), cells = layoutSketch(s).cells, edge = (c: SketchRect) => span(c, split.axis);
  const before = cells.filter(c => c.path.startsWith(path + 'a') && Math.abs(edge(c.rect)[1] - (split.at - t)) < 1e-6);
  const after = cells.filter(c => c.path.startsWith(path + 'b') && Math.abs(edge(c.rect)[0] - (split.at + t)) < 1e-6);
  const lo = Math.max(...before.map(c => edge(c.rect)[0])) + m + t, hi = Math.min(...after.map(c => edge(c.rect)[1])) - m - t;
  const a = Math.ceil(lo * 10 - 1e-6) / 10, b = Math.floor(hi * 10 + 1e-6) / 10;
  return a <= b ? [a, b] : null;
}

/** The board at `path` moved to `at`, held within its range. */
export function moveBoard(s: Sketch, path: SketchPath, at: number): SketchEdit {
  const split = nodeAt(s.root, path), range = moveRange(s, path);
  if (!split || !isSplit(split) || !range) return no('That board cannot move.');
  return ok({ ...s, root: replaceAt(s.root, path, { ...split, at: mm(Math.min(range[1], Math.max(range[0], at))) }) });
}

/** The board at `path` taken out: the larger side keeps its boards and spreads over the space the board left; what
 * stood on the other side goes with the board. */
export function removeBoard(s: Sketch, path: SketchPath): SketchEdit {
  const split = nodeAt(s.root, path), placed = layoutSketch(s).boards.find(b => b.path === path);
  if (!split || !isSplit(split) || !placed) return no('There is no board there.');
  const [lo, hi] = span(placed.rect, split.axis), keepA = split.at - lo >= hi - split.at;
  return ok({ ...s, root: replaceAt(s.root, path, keepA ? split.a : split.b) });
}

/** What the space at `path` holds; a fill with a count starts at a sensible one unless `count` says. */
export function setFill(s: Sketch, path: SketchPath, fill: SketchFill, count?: number): SketchEdit {
  const hit = layoutSketch(s).cells.find(c => c.path === path);
  if (!hit) return no('There is no space there.');
  const h = hit.rect.y1 - hit.rect.y0, range = fillRange(fill, h);
  if ((fill === 'shelves' || fill === 'drawers') && !range) return no(`This space is too low for ${fill}.`);
  const n = range ? Math.min(range[1], Math.max(range[0], count ?? defaultCount(fill, h) ?? range[0])) : undefined;
  const { count: _count, ...rest } = hit.cell;
  return ok({ ...s, root: replaceAt(s.root, path, { ...rest, fill, ...(n !== undefined ? { count: n } : {}) }) });
}

/** How the space at `path` closes, and the side a single leaf hinges on. */
export function setFront(s: Sketch, path: SketchPath, front: SketchFront, hinge?: 'left' | 'right'): SketchEdit {
  const cell = nodeAt(s.root, path);
  if (!cell || isSplit(cell)) return no('There is no space there.');
  const { hinge: _hinge, ...rest } = cell;
  return ok({ ...s, root: replaceAt(s.root, path, { ...rest, front, ...(front === 'door' && hinge ? { hinge } : {}) }) });
}

/** The frame at a new outer size: every board keeps its place in proportion, on whole millimetres. Refused when a
 * space would get smaller than one that takes a shelf. */
export function resizeFrame(s: Sketch, size: Partial<Pick<Sketch, 'w' | 'h' | 'd'>>): SketchEdit {
  const next = { ...s, ...Object.fromEntries(Object.entries(size).map(([k, v]) => [k, mm(v)])) } as Sketch;
  for (const key of ['w', 'h', 'd'] as const) {
    const [lo, hi] = SKETCH_FRAME[key];
    if (next[key] < lo || next[key] > hi) return no(`The ${{ w: 'width', h: 'height', d: 'depth' }[key]} must be ${lo}–${hi} cm.`);
  }
  const was = sketchInterior(s), now = sketchInterior(next), sx = now.W / was.W, sy = now.H / was.H;
  const scale = (node: SketchNode): SketchNode => isSplit(node)
    ? { ...node, at: mm(node.at * (node.axis === 'v' ? sx : sy)), a: scale(node.a), b: scale(node.b) }
    : node;
  const scaled = { ...next, root: scale(s.root) };
  const small = layoutSketch(scaled).cells.find(c => c.rect.x1 - c.rect.x0 < SKETCH_MIN_SPACE.w - 1e-6 || c.rect.y1 - c.rect.y0 < SKETCH_MIN_SPACE.h - 1e-6);
  if (small) return no(`That leaves a space smaller than ${SKETCH_MIN_SPACE.w} × ${SKETCH_MIN_SPACE.h} cm: take out a board first.`);
  // Counts follow the new heights.
  const recount = (node: SketchNode, rect: SketchRect): SketchNode => {
    if (!isSplit(node)) return refit(node, rect.y1 - rect.y0);
    const t = SKETCH_BOARD / 2, [a, b] = node.axis === 'v'
      ? [{ ...rect, x1: node.at - t }, { ...rect, x0: node.at + t }] : [{ ...rect, y1: node.at - t }, { ...rect, y0: node.at + t }];
    return { ...node, a: recount(node.a, a), b: recount(node.b, b) };
  };
  return ok({ ...scaled, root: recount(scaled.root, { x0: 0, x1: now.W, y0: 0, y1: now.H }) });
}

/** Spaces with equal clear sizes: the uprights (or flat boards) of a run of same-axis boards spread evenly. */
export function spreadEvenly(s: Sketch, path: SketchPath): SketchEdit {
  const placed = layoutSketch(s).boards.find(b => b.path === path);
  if (!placed) return no('There is no board there.');
  const axis = placed.split.axis, chain: SketchPath[] = [];
  // The boards of the same axis in the same run: this one and those nested straight down its sides.
  const collect = (p: SketchPath) => {
    const n = nodeAt(s.root, p);
    if (n && isSplit(n) && n.axis === axis) { collect(p + 'a'); chain.push(p); collect(p + 'b'); }
  };
  collect(path);
  const [lo, hi] = span(placed.rect, axis), each = (hi - lo - chain.length * SKETCH_BOARD) / (chain.length + 1);
  let root = s.root;
  chain.forEach((p, k) => {
    const n = nodeAt(root, p) as Extract<SketchNode, { axis: SketchAxis }>;
    root = replaceAt(root, p, { ...n, at: mm(lo + (k + 1) * each + k * SKETCH_BOARD + SKETCH_BOARD / 2) });
  });
  const next = { ...s, root };
  return layoutSketch(next).cells.some(c => c.rect.x1 - c.rect.x0 < SKETCH_MIN_SPACE.w - 1e-6 || c.rect.y1 - c.rect.y0 < SKETCH_MIN_SPACE.h - 1e-6)
    ? no('Spread evenly, a space would be too small: move the boards inside it first.') : ok(next);
}
