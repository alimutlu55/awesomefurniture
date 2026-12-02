/**
 * A wall's face as it is built, seen from the room: its outline from `start` to `end` along the wall (as an
 * opening's offset), `height` tall or as its shape is drawn, with its doors and windows cut out. Plain data in scene
 * centimetres, `x` along the wall and `y` up; the viewport extrudes it through the wall's thickness.
 */
import type { StudioOpening } from './studio';
import { isWallUtility } from './wall-utilities';

export interface FacePoint { readonly x: number; readonly y: number }
/** The outline, and the holes cut through it (windows). */
export interface WallFaceShape { readonly outer: readonly FacePoint[]; readonly holes: readonly (readonly FacePoint[])[] }

const rect = (l: number, r: number, b: number, t: number): FacePoint[] => [{ x: l, y: b }, { x: l, y: t }, { x: r, y: t }, { x: r, y: b }];

/** Doors and archways are notches from the floor, windows are holes; wall items (sockets, switches) cut nothing. */
export function wallFaceShape(start: number, end: number, height: number, openings: readonly StudioOpening[],
  outline?: readonly { readonly t: number; readonly y: number }[]): WallFaceShape {
  const cuts = openings.filter(o => !isWallUtility(o.kind));
  const holes = cuts.filter(o => outline || o.sill >= 1).map(o => rect(o.offset - o.width / 2, o.offset + o.width / 2, o.sill, o.sill + o.height));
  if (outline) return { outer: outline.map(p => ({ x: p.t, y: p.y })), holes };
  const outer: FacePoint[] = [{ x: start, y: 0 }];
  for (const o of cuts.filter(o => o.sill < 1).sort((p, q) => p.offset - q.offset)) {
    const l = o.offset - o.width / 2, r = o.offset + o.width / 2, top = Math.min(height - 1, o.height);
    outer.push({ x: l, y: 0 }, { x: l, y: top }, { x: r, y: top }, { x: r, y: 0 });
  }
  outer.push({ x: end, y: 0 }, { x: end, y: height }, { x: start, y: height });
  return { outer, holes };
}
