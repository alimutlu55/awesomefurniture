import { type Front, isFrontBoard } from '../drawings/fronts';
import type { Vec3 } from '../../../basics/domain/geometry/vec3';
import type { Board } from './cabinet-boards';

export const extent = (b: Board) => ({ x: b.x1 - b.x0, y: b.y1 - b.y0, z: b.z1 - b.z0 });

/** How far a board is turned from level about the depth (radians, up to the right; 0 for one set square): a top
 * under a sloped ceiling, whose box is far thicker than the board itself. */
export function tiltOf(b: Board): number {
  const e = extent(b), o = b.outline;
  // A formed board is bent, not tilted: its band is not a slope (board-shape.ts).
  if (b.form) return 0;
  if (!o || o.length < 2 || Math.min(e.x, e.y, e.z) <= b.cut.thickness + .05) return 0;
  // Its outline's first side runs along the slope, from one end of its underside to the other.
  return Math.atan2(o[1]!.y - o[0]!.y, o[1]!.x - o[0]!.x);
}

/** How far a board is turned from level front-to-back about the width (radians; 0 for square): an attic top sloped along `z`. */
export function depthTiltOf(b: Board): number {
  const e = extent(b), o = b.sideOutline;
  if (b.form || !o || o.length < 2 || Math.min(e.x, e.y, e.z) <= b.cut.thickness + .05) return 0;
  return Math.atan2(o[1]!.y - o[0]!.y, o[1]!.x - o[0]!.x);
}

/** The lowest and highest point of a board's side profile (z, y) straight up from depth `z`, or its box's when it has
 * none (board-grain.ts). Centimetres. */
export function profileAt(b: Pick<Board, 'y0' | 'y1' | 'sideOutline'>, z: number): [number, number] {
  const o = b.sideOutline;
  if (!o?.length) return [b.y0, b.y1];
  const ys = o.flatMap((p, i) => {
    const q = o[(i + 1) % o.length]!;
    if ((p.x - z) * (q.x - z) > 0) return [];
    return Math.abs(q.x - p.x) < 1e-9 ? [p.y, q.y] : [p.y + (q.y - p.y) * (z - p.x) / (q.x - p.x)];
  });
  return ys.length ? [Math.min(...ys), Math.max(...ys)] : [b.y0, b.y1];
}

/** How high an upright stands at depth `z`: the top of its side profile there when it is cut to a front-to-back slope,
 * else the top of its box. Centimetres. */
export const uprightTopAt = (b: Pick<Board, 'y0' | 'y1' | 'sideOutline'>, z: number) => profileAt(b, z)[1];

/** The axis a board is thinnest along: x for a side or partition, y for a shelf, top or base (a sloped top too), z for a
 * back or a front. */
export function thinAxis(b: Board): 'x' | 'y' | 'z' {
  // A formed board (a rounded carcass corner) goes with the top or the base it carries on round.
  if (b.form || depthTiltOf(b)) return 'y';
  const e = extent(b), tilt = tiltOf(b);
  if (tilt) return Math.abs(Math.cos(tilt)) >= Math.abs(Math.sin(tilt)) ? 'y' : 'x';
  return e.x <= e.y && e.x <= e.z ? 'x' : e.y <= e.z ? 'y' : 'z';
}

/** The heights a board occupies at `x`: its sloped outline's where it has one, else its box's. */
export function heightsAt(b: Board, x: number): [number, number] {
  const outline = b.outline;
  if (!outline) return [b.y0, b.y1];
  const ys: number[] = [];
  outline.forEach((p, k) => {
    const q = outline[(k + 1) % outline.length]!;
    if ((p.x - x) * (q.x - x) <= 0 && Math.abs(q.x - p.x) > 1e-6) ys.push(p.y + (q.y - p.y) * (x - p.x) / (q.x - p.x));
  });
  return ys.length ? [Math.min(...ys), Math.max(...ys)] : [b.y0, b.y1];
}

export const centre = (b: Board): Vec3 => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];

/** The cut front that is this board. */
export const frontOf = (fronts: readonly Front[], b: Board) => fronts.find(f => isFrontBoard(f, b));
