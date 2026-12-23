import { unitAxes } from '../../furniture/domain/kitchen/kitchen-runs';
import { wallLine } from '../../design/domain/studio/studio';
import type { Studio, StudioOpening } from '../../design/domain/studio/studio';
import { isWallUtility } from '../../design/domain/studio/wall-utilities';

/** A piece standing in the room: its centre on the floor plan, the height its bottom is at, its turn and its size (cm). */
export interface StandingBox {
  readonly x: number; readonly y: number; readonly z: number; readonly angle: number;
  readonly w: number; readonly h: number; readonly d: number;
}

/** How near the wall's face a piece stands for it to be in front of an opening there, and how much it must overlap the
 * opening (along the wall and up it) to cover it. A base unit under a window sill covers nothing; a wall unit across a
 * window, or anything across a door, does. */
const AGAINST = 8, OVERLAP = 2;

/**
 * The doors, windows and archways of the room that a piece covers (a socket, a pipe or a radiator is built round, so it
 * is not counted): it stands against their wall and overlaps the opening both
 * along the wall and up it. Read before furniture is set along a wall for a person (a ready-made set), so it goes where
 * it leaves every door and window clear.
 */
export function coveredOpenings(studio: Studio, pieces: readonly StandingBox[]): StudioOpening[] {
  return studio.openings.filter(opening => {
    if (isWallUtility(opening.kind)) return false;
    const wall = studio.walls.find(w => w.id === opening.wall), line = wall && wallLine(studio, wall);
    if (!wall || !line) return false;
    const from = opening.offset - opening.width / 2, to = opening.offset + opening.width / 2;
    return pieces.some(piece => {
      const { u, v } = unitAxes(piece.angle);
      const corners = [-1, 1].flatMap(s => [-1, 1].map(t => ({
        x: piece.x + u.x * s * piece.w / 2 + v.x * t * piece.d / 2, z: piece.z + u.z * s * piece.w / 2 + v.z * t * piece.d / 2,
      })));
      const along = corners.map(c => (c.x - line.a.x) * line.ux + (c.z - line.a.z) * line.uz);
      const out = corners.map(c => (c.x - line.a.x) * line.nx + (c.z - line.a.z) * line.nz);
      const nearWall = Math.min(...out) < wall.thickness / 2 + AGAINST && Math.max(...out) > 0;
      const overAlong = Math.min(to, Math.max(...along)) - Math.max(from, Math.min(...along));
      const overUp = Math.min(opening.sill + opening.height, piece.y + piece.h) - Math.max(opening.sill, piece.y);
      return nearWall && overAlong > OVERLAP && overUp > OVERLAP;
    });
  });
}
