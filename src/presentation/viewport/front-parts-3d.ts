import * as THREE from 'three';
import type { FrontNumbers } from '../../domain/wardrobe/front-geometries';
import type { Point2 } from './frame-geometry';

/** The shapes a front geometry's 3D is built from (front-style-geometry.ts): shared by every geometry's builder. */

/** The outline brought in by `x` at its sides and `y` at its bottom and top: a frame's inner edge, or a moulding's. */
export function inset(points: readonly Point2[], x: number, y: number): THREE.Vector2[] {
  const xs = points.map(p => p.x), ys = points.map(p => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return points.map(p => new THREE.Vector2(p.x < cx ? p.x + x : p.x - x, p.y < cy ? p.y + y : p.y - y));
}
export const shape = (points: readonly THREE.Vector2[]) => new THREE.Shape([...points]);
/** An extrusion `depth` deep from `z` to `z + depth`, without the groups that would make it more than one draw. */
export function slab(s: THREE.Shape, depth: number, z: number, bevel?: { size: number; thickness: number; segments?: number }) {
  const g = new THREE.ExtrudeGeometry(s, bevel ? { depth, bevelEnabled: true, bevelSize: bevel.size, bevelThickness: bevel.thickness, bevelSegments: bevel.segments ?? 4, curveSegments: 4 }
    : { depth, bevelEnabled: false });
  g.translate(0, 0, z); g.clearGroups();
  return g;
}

export type Lines = { loops: THREE.Vector2[][]; runs: THREE.Vector2[][] };
export const NO_LINES: Lines = { loops: [], runs: [] };
/** Where a leaf is drawn: where it starts from the piece's left edge (so a row's repeated slats or grooves keep one
 * rhythm across its leaves), cm. */
export interface FrontAt { readonly offsetCm: number }
/** A front's parts by the material each is drawn in: the leaf's own face, a metal frame, the infill it holds. */
export interface FrontParts {
  readonly face?: readonly THREE.BufferGeometry[];
  readonly metal?: readonly THREE.BufferGeometry[];
  readonly infill?: readonly THREE.BufferGeometry[];
  /** The infill's pane: its outline and how thick it is, centred on z = 0 (a mirror infill is drawn as a mirror on it). */
  readonly pane?: { readonly outline: readonly Point2[]; readonly depth: number };
}
/** One geometry's 3D: its parts on a leaf of this outline, `t` thick and centred on z = 0 (null: drawn as a plain slab),
 * and its shadow lines. The leaf is one the style fits (front-geometries.ts `fittedStyle` decided). */
export interface FrontBuilder {
  parts(outline: readonly Point2[], t: number, n: FrontNumbers, at: FrontAt): FrontParts | null;
  lines(outline: readonly Point2[], n: FrontNumbers, at: FrontAt): Lines;
}
