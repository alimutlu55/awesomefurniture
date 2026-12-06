import { layoutSketch, mm, replaceAt, type Sketch, type SketchCell, type SketchNode } from './sketch';
import { across, bays, cell, piece } from './sketch-catalog';
import { sketchToDesign } from './sketch-design';
import { SKETCH_FRAME, SKETCH_MAX_BAYS, defaultCount, sketchProblems } from './sketch-rules';
import { DOOR_LIMITS } from '../wardrobe/door-layout';

/**
 * A piece drawn for a size, as a joiner would start one: bays of about 55 cm, a hanging rail, drawers under shelves,
 * then a rail again, behind doors, with a box under the top of a tall piece; a low piece is drawers and shelves. Nothing
 * is planned from what someone owns: it is a first drawing to change. Whatever the size, it is buildable: a space that
 * cannot take what was drawn in it takes less (a rail too shallow becomes shelves, a door too wide a pair, then open).
 * Centimetres.
 */

const BAY = 55, TALL = 150, BOX = 40, DRAWERS = 66, BELOW_BOX = 230;
type Role = 'rail' | 'drawers-shelves' | 'shelves' | 'drawers';

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

/** What each bay holds, left to right: a wardrobe repeats rail, drawers under shelves, rail, shelves. */
function roles(n: number, tall: boolean): Role[] {
  const cycle: Role[] = tall ? ['rail', 'drawers-shelves', 'rail', 'shelves'] : ['drawers', 'shelves'];
  return Array.from({ length: n }, (_, k) => cycle[k % cycle.length]!);
}

function bay(role: Role, width: number, H: number, tall: boolean): SketchNode {
  const front: SketchCell['front'] = width <= DOOR_LIMITS.width ? 'door' : 'pair';
  const shelves = (h: number, f: SketchCell['front'] = front) => cell('shelves', f, { count: defaultCount('shelves', h) ?? 1 });
  // A tall bay has a box under its top, so no door is taller than a leaf can be.
  const box = tall && H >= 200 ? Math.max(BOX, H - BELOW_BOX) : 0, low = box ? mm(H - box - 1.8) : H;
  let below: SketchNode;
  if (role === 'rail') below = cell('rail', front);
  else if (role === 'drawers') below = cell('drawers', 'open', { count: defaultCount('drawers', low) ?? 1 });
  else if (role === 'drawers-shelves' && low >= DRAWERS + 40) below = across(DRAWERS, cell('drawers', 'open', { count: 3 }), shelves(low - DRAWERS - 1.8));
  else below = shelves(low);
  return box ? across(low, below, cell('empty', front)) : below;
}

/** A space that cannot take what it was given takes less: a door too wide or tall a pair, then open; a rail shelves;
 * shelves or drawers nothing. */
function less(c: SketchCell, problem: string): SketchCell {
  const { hinge: _hinge, count: _count, ...rest } = c;
  if (/door leaf/.test(problem) && c.front !== 'open') return { ...rest, ...(c.count ? { count: c.count } : {}), front: c.front === 'door' ? 'pair' : 'open' };
  if (c.fill === 'rail') return { ...c, fill: 'shelves', count: 1 };
  if (c.fill === 'drawers' && (c.count ?? 1) > 1) return { ...c, count: (c.count ?? 1) - 1 };
  return { fill: 'empty', front: c.front };
}

export function sketchForSize(size: { readonly w: number; readonly h: number; readonly d: number }): Sketch {
  const w = clamp(size.w, SKETCH_FRAME.w), h = clamp(size.h, SKETCH_FRAME.h), d = clamp(size.d, SKETCH_FRAME.d), tall = h >= TALL;
  const sketch = piece(w, h, d, (W, H) => {
    const n = Math.min(SKETCH_MAX_BAYS, Math.max(1, Math.round(W / BAY))), each = (W - (n - 1) * 1.8) / n;
    return bays(W, roles(n, tall).map(role => bay(role, each, H, tall)));
  });
  return settle(sketch);
}

/** A sketch made buildable by taking less, space by space, until nothing is left to put right (each step gives a space
 * less, so it ends): what a new size calls for after a piece drawn for one size is stretched to another. */
export function settle(start: Sketch): Sketch {
  let sketch = start;
  for (let guard = 0; guard < 200; guard++) {
    const { design, leaves } = sketchToDesign(sketch), problem = sketchProblems(sketch, design, leaves).find(p => p.path !== 'frame');
    if (!problem) break;
    const placed = layoutSketch(sketch).cells.find(c => c.path === problem.path);
    if (!placed) break;
    sketch = { ...sketch, root: replaceAt(sketch.root, placed.path, less(placed.cell, problem.message)) };
  }
  return sketch;
}
