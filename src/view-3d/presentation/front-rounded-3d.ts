import type { FrontNumbers } from '../../catalogue/domain/wardrobe/front-style-items';
import * as THREE from 'three';
import { roundedRectangle } from '../../furniture/domain/drawings/board-shape';
import { frontGeometry } from '../../furniture/domain/wardrobe/front-geometries';
import type { Point2 } from './frame-geometry';
import { shape, slab, type FrontBuilder } from './front-parts-3d';

/** A leaf's outline with the corners its style's geometry rounds (FrontGeometryDef.contour), as the board is cut; the
 * outline as it is where the geometry rounds none. Cm, the leaf's own coordinates. */
export function madeOutline(outline: readonly Point2[], style: { readonly geometry: string; readonly numbers: FrontNumbers }): Point2[] {
  const corners = frontGeometry(style.geometry)?.contour?.(style.numbers);
  if (!corners?.length) return [...outline];
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
  return roundedRectangle(Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), corners);
}

const vectors = (points: readonly Point2[]) => points.map(p => new THREE.Vector2(p.x, p.y));

/** A slab cut to its rounded outline, and that outline as its line (so the reveal follows the curve). */
export const ROUNDED_BUILDERS: Readonly<Record<'rounded', FrontBuilder>> = {
  rounded: {
    parts: (outline, t, n) => ({ face: [slab(shape(vectors(madeOutline(outline, { geometry: 'rounded', numbers: n }))), t, -t / 2)] }),
    lines: (outline, n) => ({ loops: [vectors(madeOutline(outline, { geometry: 'rounded', numbers: n }))], runs: [] }),
  },
};
