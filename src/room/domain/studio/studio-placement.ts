import { MIN_CABINET_DEPTH } from '../../../design/domain/wardrobe/cabinet-limits';
/**
 * Placing wardrobes in a room: against a wall, out of a wall, and snapping to a wall while dragged.
 * The caller supplies `collides`, the scene's own collision test (wardrobes and walls), so these rules
 * never disagree with what dragging allows. Centimetres; angles in degrees, as on a wardrobe.
 */
import { wallFace, wallLine } from '../../../design/domain/studio/studio';
import { reachAt } from '../studio-ceiling';
import type { Studio, StudioWall, WallSide } from '../../../design/domain/studio/studio';
import { boundedRoomPolygons, insideFloor } from '../room-polygons';
import { CASING_WIDTH } from '../opening-fit';

export interface Pose { readonly x: number; readonly z: number; readonly angle: number }
export interface Footprint { readonly w: number; readonly d: number }
type Collides = (pose: Pose) => boolean;

const round = (n: number) => Math.round(n * 100) / 100;
/** Half the wardrobe's extent along a floor direction, at its angle. */
function reach(pose: Pose, size: Footprint, dx: number, dz: number) {
  const a = pose.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), vx = Math.sin(a), vz = Math.cos(a);
  return Math.abs(ux * dx + uz * dz) * size.w / 2 + Math.abs(vx * dx + vz * dz) * size.d / 2;
}
/** The pose that puts the wardrobe's back flush against a face of the wall (its room side, or its back), at `along`
 * cm from corner a: facing out of that face. */
function flush(studio: Studio, w: StudioWall, along: number, size: Footprint, side: WallSide = 'front'): Pose | null {
  const line = wallLine(studio, w);
  if (!line) return null;
  const s = side === 'back' ? -1 : 1, off = (w.thickness / 2 + size.d / 2) * s, turned = line.angle + 180;
  return { x: round(line.a.x + line.ux * along + line.nx * off), z: round(line.a.z + line.uz * along + line.nz * off),
    angle: side === 'back' ? (turned > 180 ? turned - 360 : turned) : line.angle };
}

/** The pose that stands a piece against a wall's face, its left side `from` cm from the face's left end as someone
 * facing that face sees it (corner a's end in front of the wall, corner b's behind it). */
export function flushAgainst(studio: Studio, wallId: string, from: number, size: Footprint, side: WallSide = 'front'): Pose | null {
  const w = studio.walls.find(x => x.id === wallId), face = w && wallFace(studio, w, side);
  return w && face ? flush(studio, w, side === 'back' ? face.end - from - size.w / 2 : face.start + from + size.w / 2, size, side) : null;
}

/** The first free spot flush against a wall, facing into the room: longest walls first, from the middle
 * of each wall outwards, or from `near` (cm along the wall, as wallFace counts) when given; on the wall's back with `side`.
 * Null when no wall has room. */
export function placeAgainstWall(studio: Studio, size: Footprint, collides: Collides, wallId?: string, near?: number, side: WallSide = 'front'): Pose | null {
  const walls = studio.walls.filter(w => wallId === undefined || w.id === wallId).map(w => ({ w, line: wallLine(studio, w) })).filter(x => x.line && x.line.length >= size.w).sort((p, q) => q.line!.length - p.line!.length);
  for (const { w } of walls) {
    const face = wallFace(studio, w, side);
    if (!face || face.length < size.w - .01) continue;
    const min = face.start + size.w / 2, max = face.end - size.w / 2;
    const mid = near === undefined ? (min + max) / 2 : Math.max(min, Math.min(max, near));
    for (let step = 0; mid - step >= min - .01 || mid + step <= max + .01; step += 5) {
      for (const along of step ? [mid - step, mid + step] : [mid]) {
        if (along < min - .01 || along > max + .01) continue;
        const pose = flush(studio, w, along, size, side);
        if (pose && !collides(pose)) return pose;
      }
    }
    for (const along of [min, max]) {
      const pose = flush(studio, w, along, size, side);
      if (pose && !collides(pose)) return pose;
    }
  }
  return null;
}

/** The floor of a room whose walls do not close (an alcove, a U, an L): what its walls wrap, the hull of their ends,
 * so a piece is never set down outside the walls the person drew. Walls that wrap no floor a piece could take (one
 * wall, or two in line) offer what lies in front of them, as far as a piece and room to reach it. */
function openFloor(studio: Studio, size: Footprint): { x: number; z: number }[] {
  const ends: { x: number; z: number }[] = [], front: { x: number; z: number }[] = [], reachOut = 2 * Math.max(size.w, size.d) + 150;
  for (const w of studio.walls) {
    const line = wallLine(studio, w);
    if (!line) continue;
    for (const p of [line.a, line.b]) { ends.push(p); front.push(p, { x: p.x + line.nx * reachOut, z: p.z + line.nz * reachOut }); }
  }
  const wrapped = hull(ends);
  return area(wrapped) >= size.w * size.d ? wrapped : hull(front);
}
/** The convex hull of points, counter-clockwise (monotone chain). */
function hull(points: readonly { x: number; z: number }[]): { x: number; z: number }[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  if (sorted.length < 3) return sorted;
  const cross = (o: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (list: typeof sorted) => list.reduce<{ x: number; z: number }[]>((out, p) => {
    while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 1e-9) out.pop();
    out.push(p); return out;
  }, []);
  const lower = half(sorted), upper = half([...sorted].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
const area = (polygon: readonly { x: number; z: number }[]) =>
  Math.abs(polygon.reduce((sum, p, i) => { const q = polygon[(i + 1) % polygon.length]!; return sum + p.x * q.z - q.x * p.z; }, 0)) / 2;
const insidePolygon = insideFloor;
/** The four corners of a piece's footprint, drawn in by `inset` so one standing on a polygon's edge counts as in it. */
function footprintCorners(pose: Pose, size: Footprint, inset = .5) {
  const a = pose.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), vx = Math.sin(a), vz = Math.cos(a);
  const hw = Math.max(0, size.w / 2 - inset), hd = Math.max(0, size.d / 2 - inset);
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => ({ x: pose.x + ux * hw * i! + vx * hd * j!, z: pose.z + uz * hw * i! + vz * hd * j! }));
}

/** Try the centre of an enclosed room first, then work outward in floor coordinates. A room whose walls do not close
 * offers the floor in front of them. */
export function placeOnRoomFloor(studio: Studio, size: Footprint, collides: Collides, angle: number,
  /** Only this room's floor (a room of a plan, planRooms), not every room of the plan. */
  within?: readonly { x: number; z: number }[]): Pose | null {
  const samples = (min: number, max: number) => {
    if (min > max) return [];
    const mid = (min + max) / 2, positions = [mid];
    for (let offset = 10; mid + offset < max; offset += 10) positions.push(mid - offset, mid + offset);
    return positions.concat(min, max);
  };
  const rooms = within ? [within] : boundedRoomPolygons(studio), floors = rooms.length ? rooms : [openFloor(studio, size)].filter(r => r.length);
  for (const room of floors) {
    const xs = room.map(p => p.x), zs = room.map(p => p.z);
    for (const turn of [angle, (angle + 90) % 360]) {
      const oriented = { x: 0, z: 0, angle: turn };
      const halfX = reach(oriented, size, 1, 0), halfZ = reach(oriented, size, 0, 1);
      const rows = samples(Math.min(...zs) + halfZ, Math.max(...zs) - halfZ);
      const columns = samples(Math.min(...xs) + halfX, Math.max(...xs) - halfX);
      for (const z of rows) for (const x of columns) {
        // The whole footprint stands on the floor (not out through an open side or a doorway); collision rules
        // check walls and other pieces.
        const pose = { x, z, angle: turn };
        if (insidePolygon(room, x, z) && footprintCorners(pose, size).every(p => insidePolygon(room, p.x, p.z)) && !collides(pose)) return pose;
      }
    }
  }
  return null;
}

/** Whether a piece of furniture at `pose` stands with its back flush against wall `wallId`, square to it. */
export function standsAgainst(studio: Studio, wallId: string, pose: Pose, size: Footprint): boolean {
  const w = studio.walls.find(x => x.id === wallId), line = w && wallLine(studio, w);
  if (!w || !line || Math.abs(((pose.angle - line.angle) % 360 + 540) % 360 - 180) > .5) return false;
  const out = (pose.x - line.a.x) * line.nx + (pose.z - line.a.z) * line.nz;
  return Math.abs(out - (w.thickness / 2 + size.d / 2)) < 2;
}

/** Moves a wardrobe that overlaps walls out to their room side, the shortest way. Null if it cannot be
 * freed (the room is too small for it there). */
export function pushOutOfWalls(studio: Studio, pose: Pose, size: Footprint, collides: Collides): Pose | null {
  let current = pose;
  for (let round_ = 0; round_ < 4 && collides(current); round_++) {
    let best: Pose | null = null, bestMove = Infinity;
    for (const w of studio.walls) {
      const line = wallLine(studio, w);
      if (!line) continue;
      const along = (current.x - line.a.x) * line.ux + (current.z - line.a.z) * line.uz;
      const half = reach(current, size, line.ux, line.uz);
      if (along + half < -w.thickness / 2 || along - half > line.length + w.thickness / 2) continue;
      const distance = (current.x - line.a.x) * line.nx + (current.z - line.a.z) * line.nz;
      const needed = w.thickness / 2 + reach(current, size, line.nx, line.nz) - distance;
      if (needed <= 0 || distance < -w.thickness / 2 - reach(current, size, line.nx, line.nz)) continue;
      // A hair more than touching: the collision test counts a shared face as overlap, and the pose is rounded.
      const move = needed + .1;
      if (needed < bestMove) { bestMove = needed; best = { ...current, x: round(current.x + line.nx * move), z: round(current.z + line.nz * move) }; }
    }
    if (!best) break;
    current = best;
  }
  return collides(current) ? null : current;
}

/** While a wardrobe is dragged: if its back is within `distance` of a wall's room face and it is
 * nearly parallel, the pose that puts it flush and square against that wall. Else null. */
export function snapToWall(studio: Studio, pose: Pose, size: Footprint, distance = 10, maxTurn = 20): Pose | null {
  let best: { pose: Pose; gap: number } | null = null;
  for (const w of studio.walls) {
    const line = wallLine(studio, w);
    if (!line) continue;
    const turn = Math.abs(((pose.angle - line.angle) % 360 + 540) % 360 - 180);
    if (turn > maxTurn) continue;
    const along = (pose.x - line.a.x) * line.ux + (pose.z - line.a.z) * line.uz;
    if (along < -size.w / 2 || along > line.length + size.w / 2) continue;
    const back = (pose.x - line.a.x) * line.nx + (pose.z - line.a.z) * line.nz - size.d / 2 - w.thickness / 2;
    if (back < -1 || back > distance) continue;
    // Only the gap closes and the wardrobe squares up; it keeps its place along the wall.
    const snapped = flush(studio, w, along, size);
    if (snapped && (!best || back < best.gap)) best = { pose: snapped, gap: back };
  }
  return best?.pose ?? null;
}

/** Where a wardrobe stands on the floor, as the room sees it: centre, turn and size. */
export interface Standing extends Pose, Footprint {}
/** A wardrobe that fills a wall: the longest stretch of its inside face that is free of doors, windows and
 * the wardrobes already standing there, as wide as it allows (`min`–`max` cm), flush and square against
 * it, `depth` deep or less where the room in front is shallow (a walkway of 50 cm stays clear); on the wall's back
 * with `side`. Null when no stretch is wide enough. */
export function wallSpot(studio: Studio, wallId: string, standing: readonly Standing[], limits: { min: number; max: number; depth: number }, side: WallSide = 'front') {
  const w = studio.walls.find(x => x.id === wallId), line = w && wallLine(studio, w), face = w && wallFace(studio, w, side), out = side === 'back' ? -1 : 1;
  if (!w || !line || !face) return null;
  let free: [number, number][] = [[face.start, face.end]];
  const cut = (from: number, to: number) => { free = free.flatMap(([s, e]) => to <= s || from >= e ? [[s, e] as [number, number]] : [[s, from], [to, e]].filter(([p, q]) => q! - p! > .5) as [number, number][]); };
  // A wardrobe stops short of the casing beside a door or window.
  for (const o of studio.openings) if (o.wall === wallId) cut(o.offset - o.width / 2 - CASING_WIDTH, o.offset + o.width / 2 + CASING_WIDTH);
  for (const f of standing) {
    const a = f.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), vx = Math.sin(a), vz = Math.cos(a);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const x = f.x + i! * f.w / 2 * ux + j! * f.d / 2 * vx - line.a.x, z = f.z + i! * f.w / 2 * uz + j! * f.d / 2 * vz - line.a.z;
      return { along: x * line.ux + z * line.uz, out: out * (x * line.nx + z * line.nz) - w.thickness / 2 };
    });
    if (Math.min(...corners.map(c => c.out)) < limits.depth + 10 && Math.max(...corners.map(c => c.out)) > -1) cut(Math.min(...corners.map(c => c.along)), Math.max(...corners.map(c => c.along)));
  }
  const best = free.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
  if (!best || best[1] - best[0] < limits.min) return null;
  const width = Math.floor(Math.min(limits.max, best[1] - best[0])), along = best[0] + width / 2;
  const room = reachAt(studio, wallId, along, side), depth = Math.min(limits.depth, room === null ? limits.depth : Math.floor(room - 50));
  if (depth < MIN_CABINET_DEPTH) return null;
  const pose = flush(studio, w, along, { w: width, d: depth }, side);
  return pose && { pose, w: width, d: depth };
}
