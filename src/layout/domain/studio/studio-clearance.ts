/** Physical ceiling clearance, separate from the buildable profile used for automatic fitting. */
import type { WardrobeShape } from '../../../design/domain/wardrobe/shape/outline';
import type { Placed } from './studio-fit';
import type { Studio } from '../../../design/domain/studio/studio';
import { clipFloor, hasArea, type FloorPoint } from '../../../room/domain/ceiling-planes';
import { FABRIC } from '../../../room/domain/room-fabric';
import { heightOver } from '../../../basics/domain/geometry/height-over';
import { topSurface } from '../../../furniture/domain/wardrobe/shape/depth-shape';

const EPS = 1e-8;
export const CEILING_CLEARANCE_TOLERANCE = .5;

/** Prepares ceiling planes in cabinet coordinates. Reuse while a handle edits the same footprint.
 * The front and rear heights are checked together over the actual top surface. */
export function ceilingClearance(studio: Studio | undefined, f: Placed, tolerance = CEILING_CLEARANCE_TOLERANCE): (shape: WardrobeShape) => boolean {
  if (!studio) return () => false;
  const angle = f.angle * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle), base = f.y ?? 0;
  const world = (p: FloorPoint) => ({ x: f.x + (p.x - f.w / 2) * c + p.z * s, z: f.z - (p.x - f.w / 2) * s + p.z * c });
  const cabinet = (p: FloorPoint) => ({ x: (p.x - f.x) * c - (p.z - f.z) * s + f.w / 2, z: (p.x - f.x) * s + (p.z - f.z) * c });
  /** The cabinet's own floor: what of a plane is over it. */
  const within = [(p: FloorPoint) => p.x, (p: FloorPoint) => f.w - p.x, (p: FloorPoint) => p.z + f.d / 2, (p: FloorPoint) => f.d / 2 - p.z];
  const planes = FABRIC.ceilings(studio).flatMap(ceiling => ceiling.solids('piece', studio)).flatMap(({ points, bottom, bottoms }) => {
    const footprint = within.reduce<readonly FloorPoint[]>((part, side) => clipFloor(part, side), points.map(p => cabinet({ x: p.x / 10, z: -p.y / 10 })));
    const under = heightOver(points, bottoms, bottom);
    return hasArea(footprint) ? [{ footprint, height: (p: FloorPoint) => { const { x, z } = world(p); return under({ x: x * 10, y: -z * 10 }) - base; } }] : [];
  });
  return shape => {
    for (const triangle of topSurface(shape, f.d)) {
      const [a, b, c] = triangle as [typeof triangle[number], typeof triangle[number], typeof triangle[number]];
      const det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      const mx = ((b.y - a.y) * (c.z - a.z) - (c.y - a.y) * (b.z - a.z)) / det;
      const mz = ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / det;
      for (const plane of planes) {
        let patch = plane.footprint;
        for (let i = 0; i < 3; i++) {
          const p = triangle[i]!, q = triangle[(i + 1) % 3]!;
          patch = clipFloor(patch, r => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
        }
        if (!hasArea(patch)) continue;
        if (patch.some(p => a.y + mx * (p.x - a.x) + mz * (p.z - a.z) > plane.height(p) + tolerance + EPS)) return true;
      }
    }
    return false;
  };
}
