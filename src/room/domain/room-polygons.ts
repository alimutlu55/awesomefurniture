import { stepsAtCorner, type Studio, type StudioCorner } from '../../design/domain/studio/studio';

interface DirectedWall {
  readonly from: StudioCorner;
  readonly to: StudioCorner;
  readonly reverse: number;
}

/** Walk the faces of the planar wall graph rather than enumerating all possible cycles.
 * Each wall has two directed sides. At a junction, the next clockwise side from the
 * incoming wall keeps the same face on the left. Positive winding encloses a room;
 * negative winding is the unbounded exterior and must never get an area label.
 * Directions of stored walls and the order of input corners do not affect the result. */
export function boundedRoomPolygons(studio: Studio): StudioCorner[][] {
  const corners = new Map(studio.corners.map(c => [c.id, c]));
  const sides: DirectedWall[] = [], outgoing = new Map<string, number[]>(), connections = new Set<string>();
  for (const w of studio.walls) {
    const a = corners.get(w.a), b = corners.get(w.b);
    if (!a || !b || Math.hypot(b.x - a.x, b.z - a.z) < 1e-6) continue;
    const key = JSON.stringify([w.a, w.b].sort());
    if (connections.has(key)) continue;
    connections.add(key);
    const i = sides.length;
    sides.push({ from: a, to: b, reverse: i + 1 }, { from: b, to: a, reverse: i });
    for (const index of [i, i + 1]) {
      const from = sides[index]!.from.id, list = outgoing.get(from) ?? [];
      list.push(index); outgoing.set(from, list);
    }
  }
  const angle = (index: number) => {
    const { from, to } = sides[index]!;
    return Math.atan2(to.z - from.z, to.x - from.x);
  };
  const positions = new Map<number, number>();
  for (const list of outgoing.values()) {
    list.sort((a, b) => angle(a) - angle(b));
    list.forEach((side, index) => positions.set(side, index));
  }

  const visited = new Set<number>(), polygons: StudioCorner[][] = [];
  sides.forEach((_, start) => {
    if (visited.has(start)) return;
    const points: StudioCorner[] = [];
    let current = start;
    do {
      if (visited.has(current)) return;
      visited.add(current);
      const side = sides[current]!, list = outgoing.get(side.to.id)!;
      points.push(side.from);
      current = list[(positions.get(side.reverse)! - 1 + list.length) % list.length]!;
    } while (current !== start);
    let twiceArea = 0;
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]!;
      twiceArea += p.x * q.z - q.x * p.z;
    });
    // Bridges can be visited in both directions in the same face; their areas cancel.
    if (points.length >= 3 && twiceArea > 1e-6) polygons.push(points);
  });
  return polygons;
}

export type FloorPoint = { readonly x: number; readonly z: number };

/** Every enclosed room's floor as a plain outline: its corners in order round it. A wall that ends inside the room is
 * walked out and back by the face that holds it, which adds nothing to the floor, so it is left out. Empty when no
 * walls close a loop (a single wall, a corner, an alcove). What is drawn flat over a plan (its floor, its ceiling)
 * follows these, one for each room. */
export function roomFloors(studio: Studio): StudioCorner[][] {
  return boundedRoomPolygons(studio).map(face => {
    const ring = [...face];
    for (let i = 0; ring.length > 2 && i < ring.length;) {
      const n = ring.length;
      if (ring[(i + n - 1) % n]!.id !== ring[(i + 1) % n]!.id) { i++; continue; }
      // The far end of a wall standing into the room, between two passes of the same corner: both go.
      ring.splice(i, 1);
      ring.splice(i % ring.length, 1);
      i = Math.max(0, i - 1);
    }
    return ring;
  }).filter(ring => ring.length > 2);
}

/** Whether the point lies on the polygon's floor (even-odd). */
export function insideFloor(polygon: readonly FloorPoint[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!, b = polygon[(i + 1) % polygon.length]!;
    if ((a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z)) inside = !inside;
  }
  return inside;
}

const floorArea = (polygon: readonly FloorPoint[]) =>
  Math.abs(polygon.reduce((sum, p, i) => { const q = polygon[(i + 1) % polygon.length]!; return sum + p.x * q.z - q.x * p.z; }, 0)) / 2;

/** A room's floor inside its walls: the outline its walls' inner faces make (each side of the floor moved in by half its
 * wall's thickness; a wall that stands into the room is walked round). */
function insideOutline(studio: Studio, floor: readonly StudioCorner[]): FloorPoint[] {
  const n = floor.length, half = (a: string, b: string) => (studio.walls.find(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))?.thickness ?? 0) / 2;
  // Each side of the floor (walked with the room on its left, as boundedRoomPolygons gives it), moved in to its wall's face.
  const sides = floor.map((p, i) => {
    const q = floor[(i + 1) % n]!, length = Math.hypot(q.x - p.x, q.z - p.z) || 1, ux = (q.x - p.x) / length, uz = (q.z - p.z) / length, t = half(p.id, q.id);
    return { x: p.x - uz * t, z: p.z + ux * t, ux, uz, length, thickness: 2 * t };
  });
  return sides.flatMap((side, i) => {
    const before = sides[(i + n - 1) % n]!, det = before.ux * side.uz - before.uz * side.ux;
    const end = { x: before.x + before.ux * before.length, z: before.z + before.uz * before.length };
    // In line (a wall carried on, or the end of one standing into the room): each face's own point at the corner.
    if (Math.abs(det) < 1e-6 || stepsAtCorner(before.thickness, side.thickness, before.ux * side.ux + before.uz * side.uz, det))
      return Math.hypot(end.x - side.x, end.z - side.z) < 1e-6 ? [{ x: side.x, z: side.z }] : [end, { x: side.x, z: side.z }];
    const r = ((side.x - before.x) * side.uz - (side.z - before.z) * side.ux) / det;
    return [{ x: before.x + before.ux * r, z: before.z + before.uz * r }];
  });
}
/** A room's area, in cm²: its floor inside its walls, as a tape measure gives it (400 by 350 between the walls is 14 m²).
 * The one answer wherever a room's area is shown or told. */
export const roomArea = (studio: Studio, floor: readonly StudioCorner[]): number => floorArea(insideOutline(studio, floor));

/** An enclosed room of the plan: its floor and the walls whose room side faces into it (the walls a piece in it can
 * stand against). A dividing wall faces one of the rooms it divides, the one it was drawn facing. */
export interface PlanRoom { readonly floor: readonly StudioCorner[]; readonly walls: readonly string[] }

/** The plan's enclosed rooms, smallest first, so a room drawn inside another is found before the one around it. */
export function planRooms(studio: Studio): PlanRoom[] {
  const floors = boundedRoomPolygons(studio).sort((p, q) => floorArea(p) - floorArea(q));
  const corners = new Map(studio.corners.map(c => [c.id, c]));
  const walls = floors.map(() => [] as string[]);
  for (const w of studio.walls) {
    const a = corners.get(w.a), b = corners.get(w.b), length = a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
    if (!a || !b || length < 1e-6) continue;
    // Just off the middle of its room face (the side a wardrobe against it faces, wallLine's normal).
    const nx = -(b.z - a.z) / length, nz = (b.x - a.x) / length, off = w.thickness / 2 + 1;
    const x = (a.x + b.x) / 2 + nx * off, z = (a.z + b.z) / 2 + nz * off;
    const index = floors.findIndex(floor => insideFloor(floor, x, z));
    if (index >= 0) walls[index]!.push(w.id);
  }
  return floors.map((floor, i) => ({ floor, walls: walls[i]! }));
}

/** Of `rooms` (smallest first, as planRooms gives them), the one whose floor holds the point: the innermost. */
export const roomHolding = (rooms: readonly PlanRoom[], point: FloorPoint): PlanRoom | undefined =>
  rooms.find(room => insideFloor(room.floor, point.x, point.z));

/** The enclosed room whose floor holds the point (the innermost), or undefined. */
export const roomAround = (studio: Studio, point: FloorPoint): PlanRoom | undefined => roomHolding(planRooms(studio), point);

/** In a plan of several enclosed rooms, the room the wall's room side faces into; undefined in a plan of one room
 * (or none), where every wall is the room's, so placing there reads the plan as it always has. */
export function roomOfWall(studio: Studio, wallId: string | undefined): PlanRoom | undefined {
  if (wallId === undefined) return undefined;
  const rooms = planRooms(studio);
  return rooms.length > 1 ? rooms.find(room => room.walls.includes(wallId)) : undefined;
}
