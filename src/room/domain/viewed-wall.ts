import { wallLine, type Studio } from '../../design/domain/studio/studio';
import { insideFloor, planRooms, roomHolding, type PlanRoom } from './room-polygons';

interface FloorVector { readonly x: number; readonly z: number }
/** The wall in view and, when the view's ray meets it, how far along it (cm from its corner a, as wallFace counts). */
export interface ViewedSpot { readonly wall: string; readonly along?: number }

/** Wall under the view's floor-plane ray. Only room-facing surfaces count:
 * an outside orbit must see through the near cutaway wall to the far wall. */
export function viewedWall(studio: Studio, origin: FloorVector, direction: FloorVector, focus?: FloorVector): string | undefined {
  return viewedSpot(studio, origin, direction, focus)?.wall;
}

/** The wall under the view's floor-plane ray and the point on it straight ahead, so something new can stand
 * in front of the viewer. Panning just beyond an edge keeps the most directly faced wall, without a point.
 * In a plan of several rooms only the walls of the room in view count (`roomInView`): the view lowers every wall
 * whose room side faces away, so the ray would otherwise run on through a dividing wall into the next room. */
export function viewedSpot(studio: Studio, origin: FloorVector, direction: FloorVector, focus?: FloorVector): ViewedSpot | undefined {
  const length = Math.hypot(direction.x, direction.z);
  if (!Number.isFinite(length) || length < 1e-6) return undefined;
  const dx = direction.x / length, dz = direction.z / length;
  const rooms = planRooms(studio), room = rooms.length > 1 ? roomInView(rooms, origin, { x: dx, z: dz }, focus) : undefined;
  const walls = room ? studio.walls.filter(wall => room.walls.includes(wall.id)) : studio.walls;
  let hit: { id: string; distance: number; along: number } | undefined;
  let facing: { id: string; score: number } | undefined;
  for (const wall of walls) {
    const line = wallLine(studio, wall);
    if (!line || line.length < .01) continue;
    const dot = dx * line.nx + dz * line.nz;
    // When panning just beyond an edge, retain the most directly faced wall. A room of a plan always offers one of
    // its own walls, the most nearly ahead, even when none faces the viewer (looking at the back of a dividing wall).
    if ((room || dot < -1e-6) && (!facing || -dot > facing.score)) facing = { id: wall.id, score: -dot };
    if (dot >= -1e-6) continue;
    const side = (origin.x - line.a.x) * line.nx + (origin.z - line.a.z) * line.nz;
    const distance = (wall.thickness / 2 - side) / dot;
    if (distance < 0) continue;
    const along = (origin.x + dx * distance - line.a.x) * line.ux
      + (origin.z + dz * distance - line.a.z) * line.uz;
    if (along < 0 || along > line.length) continue;
    if (!hit || distance < hit.distance) hit = { id: wall.id, distance, along };
  }
  return hit ? { wall: hit.id, along: hit.along } : facing ? { wall: facing.id } : undefined;
}

/** The wall nearest a point of the floor, of the room that point is in, and how far along it the point lies. */
export function nearestSpot(studio: Studio, point: FloorVector): ViewedSpot | undefined {
  const room = roomHolding(planRooms(studio), point);
  let best: { wall: string; along: number; distance: number } | undefined;
  for (const wall of studio.walls) {
    const line = wallLine(studio, wall);
    if (!line || line.length < .01 || room && !room.walls.includes(wall.id)) continue;
    const along = Math.max(0, Math.min(line.length, (point.x - line.a.x) * line.ux + (point.z - line.a.z) * line.uz));
    const distance = Math.hypot(line.a.x + line.ux * along - point.x, line.a.z + line.uz * along - point.z);
    if (!best || distance < best.distance) best = { wall: wall.id, along, distance };
  }
  return best && { wall: best.wall, along: best.along };
}

/** The room of a plan the person is looking at: the one holding the point the camera is focused on (its orbit
 * target, or where a dragged card is dropped), else the one the viewer stands in, else the one nearest the focus;
 * with no focus, the first the view's ray reaches. Undefined when the ray reaches none. */
export function roomInView(rooms: readonly PlanRoom[], origin: FloorVector, direction: FloorVector, focus?: FloorVector): PlanRoom | undefined {
  const around = (point: FloorVector) => roomHolding(rooms, point);
  if (focus) return around(focus) ?? around(origin) ?? nearest(rooms, focus);
  return around(origin) ?? firstReached(rooms, origin, direction);
}

/** The room whose floor's edge lies nearest the point. */
function nearest(rooms: readonly PlanRoom[], point: FloorVector): PlanRoom | undefined {
  let best: { room: PlanRoom; distance: number } | undefined;
  for (const room of rooms) room.floor.forEach((a, i) => {
    const b = room.floor[(i + 1) % room.floor.length]!, ex = b.x - a.x, ez = b.z - a.z, span = ex * ex + ez * ez;
    const t = span ? Math.max(0, Math.min(1, ((point.x - a.x) * ex + (point.z - a.z) * ez) / span)) : 0;
    const distance = Math.hypot(a.x + ex * t - point.x, a.z + ez * t - point.z);
    if (!best || distance < best.distance) best = { room, distance };
  });
  return best?.room;
}

/** The room whose floor the ray from `origin` crosses into first. */
function firstReached(rooms: readonly PlanRoom[], origin: FloorVector, direction: FloorVector): PlanRoom | undefined {
  let best: { room: PlanRoom; distance: number } | undefined;
  for (const room of rooms) room.floor.forEach((a, i) => {
    const b = room.floor[(i + 1) % room.floor.length]!, ex = b.x - a.x, ez = b.z - a.z;
    const denominator = direction.x * ez - direction.z * ex;
    if (Math.abs(denominator) < 1e-9) return;
    const distance = ((a.x - origin.x) * ez - (a.z - origin.z) * ex) / denominator;
    const along = ((a.x - origin.x) * direction.z - (a.z - origin.z) * direction.x) / denominator;
    if (distance < 0 || along < 0 || along > 1) return;
    // Just past the crossing the ray is on this room's floor (not leaving it).
    if (!insideFloor(room.floor, origin.x + direction.x * (distance + .5), origin.z + direction.z * (distance + .5))) return;
    if (!best || distance < best.distance) best = { room, distance };
  });
  return best?.room;
}
