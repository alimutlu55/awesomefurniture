/**
 * Walls drawn in the plan, point to point. Each end shares the corner it lands on, or splits the wall it lands on, so
 * walls only ever meet at a shared corner: a wall that ends on another is three walls at one corner. The 2D planner
 * draws with these under a tolerance that follows its zoom; a design spec's walls with a tolerance of its own.
 * Each returns the room as drawn; the caller checks it (`studioProblems`) and refuses an invalid one. Centimetres.
 */
import { STUDIO_DEFAULTS, STUDIO_LIMITS, cornerDegree, nextId, wallLine } from './studio';
import type { Studio, StudioCorner, StudioWall } from './studio';
import { mergeCorners, moveCorner, splitWall } from './studio-edit';
import type { StudioContext } from '../catalog/studio-context';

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
