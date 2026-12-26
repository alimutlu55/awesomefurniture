import { wallLine } from '../../design/domain/studio/studio';
import type { Studio } from '../../design/domain/studio/studio';

/** A solid the collision rules keep wardrobes out of, in the same box form as a wardrobe:
 * centre x/z, floor height y, angle in degrees, and width (along), depth (across), height. */
export interface Obstacle {
  readonly id: string;
  readonly x: number; readonly y: number; readonly z: number; readonly angle: number;
  readonly state: { readonly w: number; readonly d: number; readonly h: number };
}

/** The room kept free in front of each door and window: nothing hard, but nothing new is put there. */
export function openingAccess(studio: Studio): Obstacle[] {
  return studio.openings.flatMap(o => {
    const wall = studio.walls.find(w => w.id === o.wall), line = wall && wallLine(studio, wall);
    if (!wall || !line) return [];
    const depth = 50, off = wall.thickness / 2 + depth / 2;
    return [{ id: 'opening:' + o.id, x: line.a.x + line.ux * o.offset + line.nx * off,
      z: line.a.z + line.uz * o.offset + line.nz * off, y: o.sill, angle: line.angle,
      state: { w: o.width + 14, d: depth, h: o.height } }];
  });
}
