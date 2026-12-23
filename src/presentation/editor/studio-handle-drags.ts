/** Where the pointer takes the part of the room it holds, one function per handle of the room editor (studio-editor.ts): a
 * corner, a wall, an opening, and a ceiling shape's reach, outer edge or whole. Each reads the pointer in the plane its part
 * moves in, catches the lines the part can stand on (studio-drag.ts, studio-align.ts), notes in the drag what it caught, and
 * answers with the room it wants. How far the room lets it go is the editor's to find. */
import type { StudioContext } from '../../domain/catalog/studio-context';
import { AUTO_ALIGN_CM, alignTo, resolveAlignment, type Align, type AlignTarget } from '../../domain/geometry/alignment';
import { translateProfile } from '../../domain/geometry/profile-polygon';
import type { Carried } from '../../application/commands/studio-commands';
import { liftWholeCeiling, outerEdgeHeight, setOuterEdgeHeight } from '../../domain/studio/ceiling-edge';
import { roomHeight, wallLine } from '../../domain/studio/studio';
import type { Studio, StudioWall } from '../../domain/studio/studio';
import { ceilingFrame, reachAt, setCeilingDepth } from '../../domain/studio/studio-ceiling';
import { extendFromCorner, mergeCorners, moveCorner, moveOpening2D, moveWall } from '../../domain/studio/studio-edit';
import { surfaceProfile, withSurfaceProfile } from '../../domain/studio/surface-profile';
import { depthGuide, depthTargets, heightGuide, heightTargets, liftTargets, openingGuide, openingTargets, sideGuide, sideTargets, type Standing } from './studio-align';
import { runAxis } from './studio-ceiling-drag';
import { centredOffset, snapCorner, wallTargets, type CornerLocks, type Guide, type WallTarget } from './studio-drag';
import type { RoomHandle, StudioEditorPorts } from './studio-editor.ports';

type P = { x: number; z: number };
/** A drag under way: what is held and by which pointer, the room it began in and the last one shown, and what it has caught. */
export interface RoomDrag {
  handle: RoomHandle; pointer: number; target: HTMLElement; snapshot: string; original: Studio; last: Studio;
  client: { x: number; y: number }; ground: P | null; moved: boolean; created: string | null;
  locks: CornerLocks; lock: Align | null; lockUp: Align | null; guides: Guide[]; reason: string | null; free: boolean;
  /** Wardrobes standing against a dragged wall: they go with it. */
  carry: Carried | null;
  /** Where the dragged corner is meant to be (snapped), for its handle. */
  at: P | null;
}
/** What a drag reads beside itself. */
export interface DragView {
  readonly studioCtx: StudioContext;
  readonly picking: StudioEditorPorts['picking'];
  /** The wardrobes as they stand now: a ceiling shape lines up with them. */
  standing(): Standing[];
}
/** The room with the part `t` of the way (0 to 1) from where the last preview left it to where it is wanted; null where
 * there is no such room. */
export type WantedRoom = (t: number) => Studio | null;
type HandleDrag = (view: DragView, g: RoomDrag, e: PointerEvent) => WantedRoom | null;

/** A part of a room by its id. */
export const wallOf = (studio: Studio, id: string) => studio.walls.find(w => w.id === id);
export const ceilingOf = (studio: Studio, id: string) => studio.ceilings?.find(c => c.id === id);

/** The room the pointer asks for. Null: nothing follows it (it is over no floor, or the handle is not one dragged here). */
export function wantedRoom(view: DragView, g: RoomDrag, e: PointerEvent): WantedRoom | null {
  const drag = g.created ? dragCorner : BY_HANDLE[g.handle.kind];
  return drag ? drag(view, g, e) : null;
}

/** Dragging "+" draws a new wall from that free end; its far corner follows the pointer. */
export function startExtend(view: DragView, g: RoomDrag, e: PointerEvent) {
  const p = view.picking.groundPoint(e), extended = p && extendFromCorner(view.studioCtx, g.original, g.handle.id, p.x, p.z);
  if (!p || !extended) return;
  g.original = extended;
  g.created = extended.corners.at(-1)!.id;
  g.ground = { x: p.x, z: p.z };
}

/** A corner goes where the pointer is on the floor, squared or in line with the others; on a free wall end it joins it. */
function dragCorner(view: DragView, g: RoomDrag, e: PointerEvent): WantedRoom | null {
  const id = g.created ?? g.handle.id, c = g.original.corners.find(x => x.id === id)!, raw = floorPoint(view, g, e, c);
  if (!raw) return null;
  const snapped = g.free ? { at: { x: raw.x, z: raw.z }, locks: { x: null, z: null, ray: null, join: null }, guides: [] }
    : snapCorner(g.original, id, { x: raw.x, z: raw.z }, g.locks, AUTO_ALIGN_CM, true);
  g.locks = snapped.locks;
  g.guides = snapped.guides;
  g.at = snapped.at;
  const from = g.last.corners.find(x => x.id === id) ?? c, to = snapped.at, join = snapped.locks.join;
  return t => {
    const moved = moveCorner(view.studioCtx, g.original, id, from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t);
    return moved && join && t === 1 ? mergeCorners(view.studioCtx, moved, id, join) : moved;
  };
}

/** A wall goes across the floor, square to itself, and catches the faces of the walls it runs along. */
function dragWall(view: DragView, g: RoomDrag, e: PointerEvent): WantedRoom {
  const h = g.handle, w = wallOf(g.original, h.id)!, raw = along(view, g, e, h.nx!, h.nz!);
  const targets = wallTargets(g.original, w), hit = g.free ? null : resolveAlignment(raw, targets, { tolerance: AUTO_ALIGN_CM, hold: 1, lock: g.lock });
  g.lock = hit && { v: hit.v, label: hit.label, kind: hit.kind ?? hit.label };
  const d = hit ? hit.v : raw, before = lastDistance(g, w);
  g.guides = hit ? alignedGuide(g.original, w, d, hit) : [];
  return t => moveWall(view.studioCtx, g.original, h.id, before + (d - before) * t);
}

/** An opening goes along its wall and up it, and catches the wall's middle and the other openings, each way by itself. */
function dragOpening(view: DragView, g: RoomDrag, e: PointerEvent): WantedRoom {
  const h = g.handle, o = g.original.openings.find(x => x.id === h.id)!, w = wallOf(g.original, o.wall)!, centre = centredOffset(g.original, w);
  const d = inPlane(view, g, e, h.ux!, h.uz!), raw = o.offset + d.s, rawSill = o.sill + d.y;
  const near = openingTargets(g.original, o);
  const lock = g.free ? null : alignTo(raw, [...(centre === null ? [] : [{ v: centre, label: 'Centred on the wall' }]), ...near.along], g.lock, AUTO_ALIGN_CM, 1);
  const lockUp = g.free ? null : alignTo(rawSill, near.up, g.lockUp, AUTO_ALIGN_CM, 1);
  g.lock = lock; g.lockUp = lockUp;
  const target = lock ? lock.v : raw, sill = lockUp ? lockUp.v : rawSill, cur = g.last.openings.find(x => x.id === h.id)!;
  g.guides = [...lock ? (lock.label === 'Centred on the wall' ? centreGuide(g.original, w) : openingGuide(g.original, w, lock.v, null)) : [], ...lockUp ? openingGuide(g.original, w, null, lockUp.v) : []];
  return t => moveOpening2D(view.studioCtx, g.original, h.id, cur.offset + (target - cur.offset) * t, cur.sill + (sill - cur.sill) * t);
}

/** How far a ceiling shape reaches into the room: to a wall, another shape or the face of a wardrobe. */
function dragDepth(view: DragView, g: RoomDrag, e: PointerEvent): WantedRoom {
  const h = g.handle, c = ceilingOf(g.original, h.id)!, raw = c.depth + along(view, g, e, h.nx!, h.nz!), fr = ceilingFrame(g.original, c)!;
  // Snaps to the wall opposite, so a staircase can span the whole room.
  const opposite = reachAt(g.original, c.wall, (fr.along.from + fr.along.to) / 2);
  const lock = g.free ? null : alignTo(raw, [...opposite === null ? [] : [{ v: Math.round(opposite * 10) / 10, label: 'Wall' }], ...depthTargets(g.original, c, view.standing())], g.lock, AUTO_ALIGN_CM, 1);
  g.lock = lock;
  g.guides = lock ? depthGuide(g.original, c, lock.v, h.y) : [];
  const target = lock ? lock.v : raw, from = ceilingOf(g.last, h.id)?.depth ?? c.depth;
  return t => setCeilingDepth(g.original, h.id, from + (target - from) * t);
}

/** The outer edge of a ceiling shape goes up or down, the edge at its wall staying where it is. */
function dragTilt(view: DragView, g: RoomDrag, e: PointerEvent): WantedRoom {
  const h = g.handle, c = ceilingOf(g.original, h.id)!, axis = runAxis(ceilingFrame(g.original, c)!, c);
  const rawHeight = outerEdgeHeight(c) + inPlane(view, g, e, axis.x, axis.z).y;
  const lock = g.free ? null : alignTo(rawHeight, heightTargets(g.original, c, view.standing()), g.lock, AUTO_ALIGN_CM, 1);
  g.lock = lock;
  const height = lock ? lock.v : rawHeight;
  g.guides = lock ? heightGuide(g.original, c, h, lock.v) : [];
  const from = outerEdgeHeight(ceilingOf(g.last, h.id)!);
  return t => setOuterEdgeHeight(g.original, h.id, from + (height - from) * t);
}

/** The whole ceiling, as one: up or down (a box lowered, a staircase raised), and along its wall. */
function dragLift(view: DragView, g: RoomDrag, e: PointerEvent): WantedRoom {
  const h = g.handle, c = ceilingOf(g.original, h.id)!, top = roomHeight(g.original), fr = ceilingFrame(g.original, c)!, ref = { kind: 'ceiling' as const, id: h.id };
  const dy = inPlane(view, g, e, 1, 0).y, dx = c.run === 'along' ? inPlane(view, g, e, fr.line.ux, fr.line.uz).s : 0;
  const cap = top - Math.max(...c.profile.map(p => p.y));
  const hit: AlignTarget<number> | null = g.free ? null
    : resolveAlignment(dy, liftTargets(c, heightTargets(g.original, c, view.standing())), { tolerance: AUTO_ALIGN_CM, within: [-1e6, cap], hold: 1, lock: g.lock });
  const side: AlignTarget<number> | null = g.free || !dx ? null : resolveAlignment(dx, sideTargets(g.original, c, view.standing()), { tolerance: AUTO_ALIGN_CM, hold: 1, lock: g.lockUp });
  g.lock = hit && { v: hit.v, label: hit.label };
  g.lockUp = side && { v: side.v, label: side.label };
  g.guides = [...hit ? heightGuide(g.original, c, h, hit.src!) : [], ...side ? sideGuide(g.original, c, side.src!) : []];
  const lift = Math.min(cap, hit ? hit.v : dy), shift = side ? side.v : dx, before = (ceilingOf(g.last, h.id)?.profile[0]!.y ?? c.profile[0]!.y) - c.profile[0]!.y;
  const sideBefore = c.run === 'along' ? (ceilingOf(g.last, h.id)?.profile[0]!.t ?? c.profile[0]!.t) - c.profile[0]!.t : 0;
  return t => {
    const lifted = liftWholeCeiling(g.original, h.id, before + (lift - before) * t), sp = lifted && surfaceProfile(lifted, ref, 'front');
    if (!lifted || !sp || !shift && !sideBefore) return lifted;
    return withSurfaceProfile(lifted, ref, translateProfile(sp.points, sideBefore + (shift - sideBefore) * t, 0, sp.bounds), 'front');
  };
}

/** A "+" is dragged as the corner it made (`startExtend`); a piece's turn is the piece's own (room-piece-editor.ts). */
const BY_HANDLE: Partial<Record<RoomHandle['kind'], HandleDrag>> = { corner: dragCorner, wall: dragWall, opening: dragOpening, depth: dragDepth, tilt: dragTilt, lift: dragLift };

/** Pointer travel in the vertical editing plane. */
function inPlane({ picking }: DragView, { handle: h, client }: RoomDrag, e: PointerEvent, dx: number, dz: number) {
  const o = picking.screenPoint({ x: h.x, y: h.y, z: h.z }), a = picking.screenPoint({ x: h.x + dx * 50, y: h.y, z: h.z + dz * 50 }), b = picking.screenPoint({ x: h.x, y: h.y + 50, z: h.z });
  const u = { x: (a.x - o.x) / 50, y: (a.y - o.y) / 50 }, v = { x: (b.x - o.x) / 50, y: (b.y - o.y) / 50 }, det = u.x * v.y - u.y * v.x;
  const mx = e.clientX - client.x, my = e.clientY - client.y;
  // Looking straight along the run, only the height can follow the pointer.
  if (Math.abs(det) < .02 * Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y) + 1e-6) return { s: 0, y: (mx * v.x + my * v.y) / Math.max(1e-6, v.x * v.x + v.y * v.y) };
  return { s: (mx * v.y - my * v.x) / det, y: (u.x * my - u.y * mx) / det };
}
/** Pointer travel along a floor direction, measured on screen. */
function along({ picking }: DragView, { handle: h, client }: RoomDrag, e: PointerEvent, dx: number, dz: number) {
  const a = picking.screenPoint({ x: h.x, y: h.y, z: h.z }), b = picking.screenPoint({ x: h.x + dx * 50, y: h.y, z: h.z + dz * 50 });
  const sx = (b.x - a.x) / 50, sy = (b.y - a.y) / 50, len2 = sx * sx + sy * sy;
  return len2 < 1e-4 ? 0 : ((e.clientX - client.x) * sx + (e.clientY - client.y) * sy) / len2;
}
/** Where a point that stood at `from` is now, moved over the floor with the pointer; null off the floor. */
function floorPoint({ picking }: DragView, { ground: start }: RoomDrag, e: PointerEvent, from: P): P | null {
  const g = picking.groundPoint(e);
  if (!g || !start) return null;
  return { x: from.x + g.x - start.x, z: from.z + g.z - start.z };
}

/** How far the dragged wall has moved so far: the last valid preview, along its room side. */
function lastDistance(g: RoomDrag, w: StudioWall) {
  const a0 = wallLine(g.original, w)!, now = wallOf(g.last, w.id), a1 = now && wallLine(g.last, now);
  return a1 ? (a1.a.x - a0.a.x) * a0.nx + (a1.a.z - a0.a.z) * a0.nz : 0;
}
/** A line on the plane the moved wall shares with the part it lines up with, from that part to the wall. */
function alignedGuide(studio: Studio, w: StudioWall, d: number, hit: WallTarget): Guide[] {
  const line = wallLine(studio, w)!, src = hit.src;
  if (!src) return [];
  const ends = [line.a, line.b].map(p => ({ x: p.x + line.nx * d, z: p.z + line.nz * d }));
  const shift = hit.plane - d, face = ends.map(p => ({ x: p.x + line.nx * shift, z: p.z + line.nz * shift }));
  const nearest = face.sort((p, q) => Math.hypot(p.x - src.x, p.z - src.z) - Math.hypot(q.x - src.x, q.z - src.z))[0]!;
  return [{ a: { ...src, y: 2 }, b: { ...nearest, y: 2 }, label: hit.label }];
}
/** A line from the middle of the wall's face into the room. */
function centreGuide(studio: Studio, w: StudioWall): Guide[] {
  const line = wallLine(studio, w)!, mid = centredOffset(studio, w)!, at = { x: line.a.x + line.ux * mid, z: line.a.z + line.uz * mid };
  return [{ a: { x: at.x + line.nx * w.thickness / 2, z: at.z + line.nz * w.thickness / 2 }, b: { x: at.x + line.nx * 70, z: at.z + line.nz * 70 }, label: 'Centred on the wall' }];
}
