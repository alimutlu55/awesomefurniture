/**
 * A wall's face as it is built, seen from the room: its outline from `start` to `end` along the wall (as an
 * opening's offset), `height` tall or as its shape is drawn, with its doors and windows cut out. Plain data in scene
 * centimetres, `x` along the wall and `y` up; the viewport extrudes it through the wall's thickness.
 */
import type { StudioOpening } from '../../design/domain/studio/studio';
import { isWallUtility } from '../../design/domain/studio/wall-utilities';
import { standsOnFloor } from './opening-fit';

export interface FacePoint { readonly x: number; readonly y: number }
/** The outline, and the holes cut through it (windows). */
export interface WallFaceShape { readonly outer: readonly FacePoint[]; readonly holes: readonly (readonly FacePoint[])[] }

const rect = (l: number, r: number, b: number, t: number): FacePoint[] => [{ x: l, y: b }, { x: l, y: t }, { x: r, y: t }, { x: r, y: b }];

const ON_FLOOR = 1e-3;

/** A drawn outline with doors and archways notched up from its floor, counter-clockwise. Each must stand on a floor
 * edge (opening-fit.ts keeps them inside the shape); corners on the floor inside a door's width are in line, so they
 * go first. One that stands on no floor (a room the rule could not repair) is left uncut rather than cut wrong. */
function notched(outline: readonly FacePoint[], doors: readonly StudioOpening[]): FacePoint[] {
  const area = outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]!; return sum + p.x * q.y - q.x * p.y; }, 0);
  let points = area < 0 ? [...outline].reverse() : [...outline];
  for (const o of [...doors].sort((p, q) => p.offset - q.offset)) {
    const l = o.offset - o.width / 2, r = o.offset + o.width / 2, n = points.length;
    const inLine = (p: FacePoint, i: number) => Math.abs(p.y) < ON_FLOOR && p.x > l && p.x < r
      && Math.abs(points[(i + n - 1) % n]!.y) < ON_FLOOR && Math.abs(points[(i + 1) % n]!.y) < ON_FLOOR;
    const kept = n - points.filter(inLine).length >= 3 ? points.filter((p, i) => !inLine(p, i)) : points;
    const at = kept.findIndex((a, i) => {
      const b = kept[(i + 1) % kept.length]!;
      return Math.abs(a.y) < ON_FLOOR && Math.abs(b.y) < ON_FLOOR && a.x <= l + ON_FLOOR && b.x >= r - ON_FLOOR;
    });
    if (at < 0) continue;
    points = [...kept.slice(0, at + 1), { x: l, y: 0 }, { x: l, y: o.height }, { x: r, y: o.height }, { x: r, y: 0 }, ...kept.slice(at + 1)]
      .filter((p, i, list) => { const q = list[(i + list.length - 1) % list.length]!; return Math.hypot(p.x - q.x, p.y - q.y) > ON_FLOOR; });
  }
  return points;
}

/** Doors and archways are notches from the floor, windows are holes; wall items (sockets, switches) cut nothing. */
export function wallFaceShape(start: number, end: number, height: number, openings: readonly StudioOpening[],
  outline?: readonly { readonly t: number; readonly y: number }[]): WallFaceShape {
  const cuts = openings.filter(o => !isWallUtility(o.kind)), doors = cuts.filter(standsOnFloor);
  const holes = cuts.filter(o => !standsOnFloor(o)).map(o => rect(o.offset - o.width / 2, o.offset + o.width / 2, o.sill, o.sill + o.height));
  if (outline) return { outer: notched(outline.map(p => ({ x: p.t, y: p.y })), doors), holes };
  const outer: FacePoint[] = [{ x: start, y: 0 }];
  for (const o of [...doors].sort((p, q) => p.offset - q.offset)) {
    const l = o.offset - o.width / 2, r = o.offset + o.width / 2, top = Math.min(height - 1, o.height);
    outer.push({ x: l, y: 0 }, { x: l, y: top }, { x: r, y: top }, { x: r, y: 0 });
  }
  outer.push({ x: end, y: 0 }, { x: end, y: height }, { x: start, y: height });
  return { outer, holes };
}
