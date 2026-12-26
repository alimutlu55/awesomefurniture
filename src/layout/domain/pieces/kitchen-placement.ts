import { besidePanel, isKitchenUnit, runOf, stackedPose, type Pose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { boxesOverlap } from '../../../basics/domain/geometry/box-collision';
import { wallFace } from '../../../design/domain/studio/studio';
import { roomOfWall } from '../../../room/domain/room-polygons';
import { placeAgainstWall } from '../../../room/domain/studio/studio-placement';
import { studioPlacementObstacles } from './room-things';
import type { CabinetData } from './cabinet-piece';
import type { Room } from './piece-model';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** A kitchen unit beside the run of `anchor`, or stacked over or under it, at the height the unit was given (a new unit
 * its starting height, a duplicate its original's). A sink or hob is put on a worktop instead (worktop-commands.ts). */
export function placeNearKitchenRun<T extends CabinetData>(studioCtx: StudioContext, room: Room, cabinet: T, anchor: CabinetData, fits: (candidate: T) => boolean): T | null {
  const cabinets = room.cabinets ?? [];
  const y = cabinet.y ?? 0, spots: Pose[] = [];
  const besideRun = (unit: CabinetData) => {
    const run = runOf(studioCtx, cabinets, unit);
    return [besidePanel(studioCtx, run[run.length - 1]!, cabinet, 1, y), besidePanel(studioCtx, run[0]!, cabinet, -1, y)];
  };
  if (Math.abs((anchor.y || 0) - y) > .5) {
    for (const other of [anchor, ...runOf(studioCtx, cabinets, anchor)]) spots.push(stackedPose(other, cabinet.state.d, y));
    const units = cabinets.filter(c => isKitchenUnit(c) && (y < .5 ? Math.abs(c.y || 0) < .5 : (c.y || 0) >= .5));
    for (const unit of units.reverse()) spots.push(...besideRun(unit));
  } else spots.push(...besideRun(anchor));
  for (const pose of spots) {
    const candidate = { ...cabinet, ...pose };
    if (fits(candidate)) return candidate;
  }
  return null;
}

/** A kitchen unit flush against a free wall of the room in view, at its own size and height, clear of doors and windows:
 * the wall in view first, nearest the point in view, then the others from the longest, from their middle outwards. Null
 * when no wall has a place. `fits` works out every board of every piece, so it is asked only where the plain boxes of what
 * stands there leave the place free: asked everywhere, it froze a full kitchen for many seconds. */
export function placeOnFreeWall<T extends CabinetData>(studioCtx: StudioContext, room: Room, cabinet: T, fits: (candidate: T) => boolean, view: { readonly wallId?: string | undefined; readonly near?: number | undefined } = {}): T | null {
  const studio = room.studio;
  if (!studio) return null;
  const inView = roomOfWall(studio, view.wallId), y = cabinet.y ?? 0, length = (wall: typeof studio.walls[number]) => wall.id === view.wallId ? Infinity : wallFace(studio, wall)?.length ?? 0;
  const walls = studio.walls.filter(wall => !inView || inView.walls.includes(wall.id)).sort((a, b) => length(b) - length(a));
  const standing = [...studioPlacementObstacles(studioCtx, studio), ...room.cabinets ?? []];
  const at = (pose: Pose | { x: number; z: number; angle: number }): T => ({ ...cabinet, ...pose, y });
  for (const wall of walls) {
    const pose = placeAgainstWall(studio, cabinet.state, spot => {
      const candidate = at(spot);
      return standing.some(other => boxesOverlap(candidate, other)) || !fits(candidate);
    }, wall.id, wall.id === view.wallId ? view.near : undefined);
    if (pose) return at(pose);
  }
  return null;
}
