/**
 * Walls drawn in the plan, point to point. Each end shares the corner it lands on, or splits the wall it lands on, so
 * walls only ever meet at a shared corner: a wall that ends on another is three walls at one corner. The 2D planner
 * draws with these under a tolerance that follows its zoom; a design spec's walls with a tolerance of its own.
 * Each returns the room as drawn; the caller checks it (`studioProblems`) and refuses an invalid one. Centimetres.
 */
import { STUDIO_DEFAULTS, STUDIO_LIMITS, cornerDegree, nextId, wallLine } from '../../design/domain/studio/studio';
import type { Studio, StudioCorner, StudioWall } from '../../design/domain/studio/studio';
import { mergeCorners, moveCorner, splitWall } from './studio-edit';
import { insideFloor, planRooms, type PlanRoom } from './room-polygons';
import type { StudioContext } from '../../catalogue/domain/studio-context';

export interface PlanPoint { readonly x: number; readonly z: number }

/** Where a point lies along a wall it is on (each part of the wall keeping its least length), nearest first. */
function wallsUnder(studio: Studio, point: PlanPoint, skip?: string) {
  return studio.walls.filter(w => skip === undefined || (w.a !== skip && w.b !== skip)).flatMap(w => {
    const line = wallLine(studio, w);
    if (!line) return [];
    const at = (point.x - line.a.x) * line.ux + (point.z - line.a.z) * line.uz;
    if (at < STUDIO_LIMITS.minWallLength || line.length - at < STUDIO_LIMITS.minWallLength) return [];
    const on = { x: line.a.x + line.ux * at, z: line.a.z + line.uz * at };
    return [{ w, at, on, across: Math.abs((point.x - line.a.x) * line.nx + (point.z - line.a.z) * line.nz), distance: Math.hypot(on.x - point.x, on.z - point.z) }];
  });
}

/** The corner a drawn wall's end is: the nearest corner within `tolerance`, else a new corner that splits the wall the
 * point lies on, else a new corner of its own. */
export function attachPoint(studioCtx: StudioContext, studio: Studio, point: PlanPoint, tolerance: number): { room: Studio; corner: StudioCorner } {
  const corner = studio.corners.map(c => ({ c, distance: Math.hypot(c.x - point.x, c.z - point.z) }))
    .filter(h => h.distance <= tolerance).sort((a, b) => a.distance - b.distance)[0]?.c;
  if (corner) return { room: studio, corner };
  const hit = wallsUnder(studio, point).filter(h => h.across <= tolerance).sort((a, b) => a.across - b.across)[0];
  const split = hit && splitWall(studioCtx, studio, hit.w.id, hit.at);
  if (split) return { room: split, corner: split.corners.at(-1)! };
  const added = { id: nextId('c', studio.corners), x: point.x, z: point.z };
  return { room: { ...studio, corners: [...studio.corners, added] }, corner: added };
}

/** A wall drawn from one point to another, each end attached as `attachPoint` says; null when both ends are one corner. */
export function drawWall(studioCtx: StudioContext, studio: Studio, from: PlanPoint, to: PlanPoint, tolerance: number,
  size: Pick<StudioWall, 'thickness' | 'height'> = { thickness: STUDIO_DEFAULTS.thickness, height: STUDIO_DEFAULTS.height }): Studio | null {
  const first = attachPoint(studioCtx, studio, from, tolerance), second = attachPoint(studioCtx, first.room, to, tolerance);
  if (first.corner.id === second.corner.id) return null;
  const added: StudioWall = { id: nextId('w', second.room.walls), a: first.corner.id, b: second.corner.id, thickness: size.thickness, height: size.height };
  return { ...second.room, walls: [...second.room.walls, added] };
}

/** A free wall end moved to where it joins: onto the corner within `tolerance` (not its own wall's other end), else
 * onto the wall it lands on, split there. Null when the corner is not a free end or lands on neither. */
export function joinFreeEnd(studioCtx: StudioContext, studio: Studio, id: string, point: PlanPoint, tolerance: number): { room: Studio | null; at: PlanPoint } | null {
  if (cornerDegree(studio, id) !== 1) return null;
  const neighbours = new Set(studio.walls.flatMap(w => w.a === id ? [w.b] : w.b === id ? [w.a] : []));
  const end = studio.corners.filter(c => c.id !== id && !neighbours.has(c.id))
    .map(c => ({ c, distance: Math.hypot(c.x - point.x, c.z - point.z) }))
    .filter(hit => hit.distance <= tolerance).sort((a, b) => a.distance - b.distance)[0]?.c;
  if (end) return { room: mergeCorners(studioCtx, moveCorner(studioCtx, studio, id, end.x, end.z)!, id, end.id), at: end };
  const hit = wallsUnder(studio, point, id).filter(h => h.distance <= tolerance).sort((a, b) => a.distance - b.distance)[0];
  const split = hit && splitWall(studioCtx, studio, hit.w.id, hit.at);
  if (!hit || !split) return null;
  return { room: mergeCorners(studioCtx, moveCorner(studioCtx, split, id, hit.on.x, hit.on.z)!, id, split.corners.at(-1)!.id), at: hit.on };
}

/** Where a point given by its measurements is in the plan: the corner within a centimetre of it; on a wall's face or
 * inside its thickness, the point square to it on the wall's centre line, or that wall's end corner where the point is
 * inside the corner itself; else the point as given. So a wall measured to another's face meets it at a shared corner. */
export function planPoint(studio: Studio, point: PlanPoint): PlanPoint {
  const near = studio.corners.find(c => Math.hypot(c.x - point.x, c.z - point.z) <= 1);
  if (near) return { x: near.x, z: near.z };
  let best: { on: PlanPoint; across: number } | null = null;
  for (const w of studio.walls) {
    const line = wallLine(studio, w);
    if (!line) continue;
    const at = (point.x - line.a.x) * line.ux + (point.z - line.a.z) * line.uz, across = Math.abs((point.x - line.a.x) * line.nx + (point.z - line.a.z) * line.nz);
    if (across > w.thickness / 2 + 1 || at < -1 || at > line.length + 1 || (best && best.across <= across)) continue;
    // Inside a corner (the thickness of the walls that meet there), the point is the corner's.
    const inCorner = (id: string) => Math.max(w.thickness, ...studio.walls.filter(o => o !== w && (o.a === id || o.b === id)).map(o => o.thickness)) / 2 + 1;
    const end = at <= inCorner(w.a) ? line.a : line.length - at <= inCorner(w.b) ? line.b : null;
    best = { across, on: end ? { x: end.x, z: end.z } : { x: Math.round((line.a.x + line.ux * at) * 10) / 10, z: Math.round((line.a.z + line.uz * at) * 10) / 10 } };
  }
  return best?.on ?? point;
}

/** The enclosed room each face of a wall looks into, as an index into `planRooms` (smallest room first), or null. */
export function wallSides(studio: Studio, rooms: readonly PlanRoom[] = planRooms(studio)): Map<string, { readonly front: number | null; readonly back: number | null }> {
  const sides = new Map<string, { front: number | null; back: number | null }>();
  for (const w of studio.walls) {
    const line = wallLine(studio, w);
    if (!line?.length) continue;
    const off = w.thickness / 2 + 1, mx = (line.a.x + line.b.x) / 2, mz = (line.a.z + line.b.z) / 2;
    const room = (s: number) => { const i = rooms.findIndex(r => insideFloor(r.floor, mx + line.nx * off * s, mz + line.nz * off * s)); return i < 0 ? null : i; };
    sides.set(w.id, { front: room(1), back: room(-1) });
  }
  return sides;
}

/** Drawn walls turned to face the room they bound: a plain wall (no door, window, fixture, ceiling shape or outline of
 * its own) whose front looks into no enclosed room while its back does is turned round, its corners swapped. A wall
 * between two rooms, and one that bounds none, stays as drawn. Whoever draws a plan need not mind which way a wall runs. */
export function faceRooms(studio: Studio): Studio {
  const sides = wallSides(studio);
  const plain = (w: StudioWall) => !w.outline && !w.section && !studio.openings.some(o => o.wall === w.id)
    && !(studio.ceilings ?? []).some(c => c.wall === w.id) && !(studio.fixtures ?? []).some(f => f.wall === w.id);
  const turn = (w: StudioWall) => { const s = sides.get(w.id); return !!s && s.front === null && s.back !== null && plain(w); };
  return studio.walls.some(turn) ? { ...studio, walls: studio.walls.map(w => turn(w) ? { ...w, a: w.b, b: w.a } : w) } : studio;
}

/** A wall of a plan given by its measurements: from one point to another, with its own thickness and height. */
export interface PlanWall { readonly from: PlanPoint; readonly to: PlanPoint; readonly thickness?: number | undefined; readonly height?: number | undefined }

/** A plan drawn from nothing: an outline's walls in order round it (closed), then each further wall, every end joined
 * to the corner or the wall it lands on, and every wall faced to the room it bounds. Walls are numbered as given;
 * a wall another ends on is split there, its second part numbered after the others. `check` says why a wall cannot
 * stand as drawn (the room's own rules); the first one refused stops the plan, named by its place in the outline or
 * in `walls`. */
export function drawPlan(studioCtx: StudioContext, outline: readonly PlanPoint[] | undefined, walls: readonly PlanWall[], size: Pick<StudioWall, 'thickness' | 'height'>,
  check: (next: Studio) => string | null): { readonly studio: Studio; readonly refused?: { readonly list: 'outline' | 'walls'; readonly index: number; readonly reason: string } } {
  const round: PlanWall[] = outline?.length ? outline.map((from, i) => ({ from, to: outline[(i + 1) % outline.length]! })) : [];
  let studio: Studio = { template: 'custom', corners: [], walls: [], openings: [] };
  const given: string[] = [];
  for (const [k, w] of [...round, ...walls].entries()) {
    const at = k < round.length ? { list: 'outline' as const, index: k } : { list: 'walls' as const, index: k - round.length };
    const drawn = drawWall(studioCtx, studio, planPoint(studio, w.from), planPoint(studio, w.to), 1, { thickness: w.thickness ?? size.thickness, height: w.height ?? size.height });
    const reason = drawn ? check(drawn) : 'A wall needs two ends apart: both points are the same corner.';
    if (!drawn || reason) return { studio, refused: { ...at, reason: reason! } };
    studio = drawn;
    given.push(drawn.walls.at(-1)!.id);
  }
  // Numbered as given: the k-th wall drawn is wall k (the part from its start, where another wall ends on it), and the
  // parts split off take the numbers after them, in the order they were made.
  const rest = studio.walls.map(w => w.id).filter(id => !given.includes(id)).sort((p, q) => Number(p.slice(1)) - Number(q.slice(1)));
  const number = new Map([...given, ...rest].map((id, i) => [id, 'w' + (i + 1)]));
  const numbered = { ...studio, walls: studio.walls.map(w => ({ ...w, id: number.get(w.id)! })).sort((p, q) => Number(p.id.slice(1)) - Number(q.id.slice(1))) };
  return { studio: faceRooms(numbered) };
}

/** The wall whose thickness holds a point of the plan, and how far along it (from its corner a) the point is: where a
 * door or window given by its place on the plan goes. Null where no wall is under the point. */
export function wallAt(studio: Studio, point: PlanPoint): { readonly wall: StudioWall; readonly along: number } | null {
  let best: { wall: StudioWall; along: number; across: number } | null = null;
  for (const wall of studio.walls) {
    const line = wallLine(studio, wall);
    if (!line) continue;
    const along = (point.x - line.a.x) * line.ux + (point.z - line.a.z) * line.uz, across = Math.abs((point.x - line.a.x) * line.nx + (point.z - line.a.z) * line.nz);
    if (across <= wall.thickness / 2 + 1 && along >= 0 && along <= line.length && (!best || across < best.across)) best = { wall, along, across };
  }
  return best;
}
