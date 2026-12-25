/**
 * What gives way to the view: the room is drawn cut open towards the camera, so the person sees what they are looking at
 * and working on. One rule for every wall and every piece of every family (a cabinet, a kitchen unit, a toilet, a bed),
 * read each frame by the 3D view; pure data in, pure data out. Centimetres, scene axes; a piece's front faces +z at angle 0.
 *
 * Walls
 * - A wall the camera stands behind (its room side faces away) lowers. A free-standing wall has nothing to reveal and a
 *   wall kept for the selection stands.
 * - In a plan of several rooms the room in view is the one holding the piece being worked on, else the one the camera is
 *   aimed at. Its far walls stand even where they face the next room, and any other room's wall standing between the
 *   camera and it lowers, whichever way it faces.
 *
 * Pieces
 * - `wall`: with its back against a lowered wall and seen from behind it, a piece that hangs there, or stands taller than
 *   a person sees over (SEE_OVER), is cut away with the wall. A low one (a base unit, a sofa) stays: the view looks over it.
 * - `sight`: whatever stands between the camera and the piece being worked on.
 * - `room`: in a plan of several rooms, a piece standing outside the room in view that blocks the view of it.
 * - `carried`: what rests on a piece (a hob on its unit) follows it: it goes when the piece goes, and stays when it stays.
 * The piece being worked on never gives way, nor what it stands on or carries; a flat piece (a rug) is in nothing's way.
 */
import { cornerDegree, wallBox, wallLine, type Studio } from '../../design/domain/studio/studio';
import { insideFloor, planRooms, type PlanRoom } from './room-polygons';
import { wallAgainst } from './scene-gaps';
import { roomInView } from './viewed-wall';

export interface ViewPoint { readonly x: number; readonly y: number; readonly z: number }
/** Which piece: its family (cabinet, fixture, furnishing) and its id there. */
export interface PieceRef { readonly family: string; readonly id: string }
/** A piece as the view sees it: its box in the room (`y` its underside) and whether it is in anything's way. */
export interface ViewBody {
  readonly key: PieceRef;
  readonly x: number; readonly y: number; readonly z: number; readonly angle: number;
  readonly width: number; readonly depth: number; readonly height: number;
  readonly blocks: boolean;
  /** Fixed to the wall behind it (a splashback): it rests on nothing, though a worktop ends right under it. */
  readonly mounted?: boolean;
}
export interface CutawayView {
  /** Where the camera is. */
  readonly eye: ViewPoint;
  /** The point on the floor the camera is aimed at (its orbit target). Without it only the camera's side counts. */
  readonly focus?: { readonly x: number; readonly z: number } | undefined;
  /** The piece being worked on. */
  readonly subject?: PieceRef | null | undefined;
  /** A wall that stands whatever the view: the selected wall, or the wall of the selected opening or wall piece. */
  readonly keep?: string | null | undefined;
}
export type CutReason = 'wall' | 'sight' | 'room' | 'carried';
export interface Cutaway {
  /** The walls that lower, in the plan's order. */
  readonly walls: readonly string[];
  /** The pieces that step aside, in the order given, each with why. */
  readonly pieces: readonly { readonly key: PieceRef; readonly why: CutReason }[];
}

/** The height a person looks over: a worktop, a breakfast bar, the back of a sofa. A piece against a lowered wall whose
 * top is above it closes the view as the wall did. */
export const SEE_OVER = 110;
/** A piece whose underside is this close above another's top rests on it (a worktop lies between a hob and its unit). */
const REST_GAP = 8;
/** The heights at which the room in view is looked at: its floor, and where hands work. */
const ROOM_SIGHT_HEIGHTS = [0, 100];
/** How far the sample points of a room's floor stand in from its corners, as a share of the way to its middle. */
const ROOM_SIGHT_INSET = .25;

export const samePiece = (a: PieceRef | null | undefined, b: PieceRef | null | undefined) => !!a && !!b && a.family === b.family && a.id === b.id;

type Box = Pick<ViewBody, 'x' | 'y' | 'z' | 'angle' | 'width' | 'depth' | 'height'>;
/** A point in a box's own axes: x along its width, y up from its underside, z towards its front. */
function local(b: Box, p: ViewPoint) {
  const a = b.angle * Math.PI / 180, dx = p.x - b.x, dz = p.z - b.z;
  return { x: dx * Math.cos(a) - dz * Math.sin(a), y: p.y - b.y, z: dx * Math.sin(a) + dz * Math.cos(a) };
}
function holds(b: Box, p: ViewPoint, margin = 0) {
  const q = local(b, p);
  return Math.abs(q.x) <= b.width / 2 + margin && Math.abs(q.z) <= b.depth / 2 + margin && q.y >= -margin && q.y <= b.height + margin;
}
/** Whether the sight line from `a` to `b` passes through the box, shrunk a little so a line grazing it does not count. */
function crosses(box: Box, a: ViewPoint, b: ViewPoint, shrink = 2) {
  const p = local(box, a), q = local(box, b);
  const lo = { x: -box.width / 2 + shrink, y: shrink, z: -box.depth / 2 + shrink }, hi = { x: box.width / 2 - shrink, y: box.height - shrink, z: box.depth / 2 - shrink };
  let t0 = 0, t1 = 1;
  for (const k of ['x', 'y', 'z'] as const) {
    const d = q[k] - p[k];
    if (Math.abs(d) < 1e-9) { if (p[k] < lo[k] || p[k] > hi[k]) return false; continue; }
    let s = (lo[k] - p[k]) / d, e = (hi[k] - p[k]) / d;
    if (s > e) [s, e] = [e, s];
    t0 = Math.max(t0, s); t1 = Math.min(t1, e);
    if (t0 > t1) return false;
  }
  return true;
}
/** The points of a piece the camera must see: its middle and four points round it, inset from its edges so a neighbour
 * that only covers a corner does not count as blocking. */
function sightTargets(b: Box): ViewPoint[] {
  const a = b.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), y = b.y + b.height / 2;
  return [[0, 0], [-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]].map(([s, t]) => ({ x: b.x + ux * s! * b.width, y: y + t! * b.height, z: b.z + uz * s! * b.width }));
}

/** A wall as the view reads it: the middle of its line, its room side, its solid, and whether it stands alone. */
interface WallFacts { readonly id: string; readonly mx: number; readonly mz: number; readonly nx: number; readonly nz: number; readonly half: number; readonly free: boolean; readonly box: Box | null }
interface Plan { readonly walls: readonly WallFacts[]; readonly rooms: readonly PlanRoom[]; readonly against: WeakMap<ViewBody, string | null>; readonly sights: WeakMap<PlanRoom, readonly ViewPoint[]> }
/** What a plan gives the view, worked out once per plan: the view asks every frame. */
const plans = new WeakMap<Studio, Plan>();
function planOf(studio: Studio): Plan {
  let plan = plans.get(studio);
  if (plan) return plan;
  const walls = studio.walls.flatMap((w): WallFacts[] => {
    const line = wallLine(studio, w), b = wallBox(studio, w);
    if (!line) return [];
    return [{ id: w.id, mx: line.a.x + line.ux * line.length / 2, mz: line.a.z + line.uz * line.length / 2, nx: line.nx, nz: line.nz, half: w.thickness / 2,
      free: cornerDegree(studio, w.a) < 2 && cornerDegree(studio, w.b) < 2,
      box: b && { x: b.x, y: 0, z: b.z, angle: b.angle, width: b.length, depth: b.thickness, height: b.height } }];
  });
  plans.set(studio, plan = { walls, rooms: planRooms(studio), against: new WeakMap(), sights: new WeakMap() });
  return plan;
}
/** How far the camera is in front of a wall's room side; negative behind it. */
const inFront = (w: WallFacts, eye: ViewPoint) => (eye.x - w.mx) * w.nx + (eye.z - w.mz) * w.nz;

/** The points of a room the camera must see: round its floor, in from the corners, at the floor and at working height. */
function roomSights(plan: Plan, room: PlanRoom): readonly ViewPoint[] {
  let sights = plan.sights.get(room);
  if (sights) return sights;
  const n = room.floor.length || 1, cx = room.floor.reduce((s, p) => s + p.x, 0) / n, cz = room.floor.reduce((s, p) => s + p.z, 0) / n;
  const spots = [{ x: cx, z: cz }, ...room.floor.map(p => ({ x: p.x + (cx - p.x) * ROOM_SIGHT_INSET, z: p.z + (cz - p.z) * ROOM_SIGHT_INSET }))]
    .filter(p => insideFloor(room.floor, p.x, p.z));
  plan.sights.set(room, sights = spots.flatMap(p => ROOM_SIGHT_HEIGHTS.map(y => ({ x: p.x, y, z: p.z }))));
  return sights;
}

/** For each piece that rests on another, the piece under it. */
function supports(bodies: readonly ViewBody[]): Map<ViewBody, ViewBody> {
  const under = new Map<ViewBody, ViewBody>();
  for (const b of bodies) {
    if (b.y <= 0 || b.mounted) continue;
    const a = bodies.find(o => o !== b && o.blocks && !o.mounted && Math.abs(b.y - (o.y + o.height)) <= REST_GAP && holds({ ...o, y: b.y, height: 0 }, b, 1));
    if (a) under.set(b, a);
  }
  return under;
}

/** What gives way for this view of the room and the pieces in it. */
export function viewCutaway(studio: Studio | undefined, bodies: readonly ViewBody[], view: CutawayView): Cutaway {
  const { eye } = view, plan = studio?.walls.length ? planOf(studio) : undefined;
  const subject = view.subject ? bodies.find(b => samePiece(b.key, view.subject)) : undefined;
  // The room in view, in a plan of several: the subject's, else the one the camera is aimed at.
  const aim = subject ?? view.focus;
  const room = plan && plan.rooms.length > 1 && aim ? roomInView(plan.rooms, eye, { x: aim.x - eye.x, z: aim.z - eye.z }, aim) : undefined;
  const sights = plan && room ? [...roomSights(plan, room), ...(view.focus && insideFloor(room.floor, view.focus.x, view.focus.z) ? ROOM_SIGHT_HEIGHTS.map(y => ({ ...view.focus!, y })) : [])] : [];

  // What the camera must see along a straight line, whatever the room's shape: the chosen piece. With nothing chosen a
  // wall the camera faces stands, so walls do not come and go with a point of aim nobody sees.
  const aimed = subject ? sightTargets(subject) : [];

  const lowered = new Set<string>();
  for (const w of plan?.walls ?? []) {
    if (w.id === view.keep) continue;
    const other = !!room && !room.walls.includes(w.id), behind = !w.free && inFront(w, eye) < -1;
    // A wall of another room whose back closes the room in view is one of that room's walls from this side.
    const closes = other && insideFloor(room!.floor, w.mx - w.nx * (w.half + 1), w.mz - w.nz * (w.half + 1));
    // A wall the camera faces lowers too where it stands in the line of sight: round a corner of the room, or a partition.
    const across = (lines: readonly ViewPoint[]) => !!w.box && lines.some(t => crosses(w.box!, eye, t, .5));
    if ((behind && !closes) || across(aimed) || (other && !behind && across(sights))) lowered.add(w.id);
  }

  const why = new Map<ViewBody, CutReason>(), solid = bodies.filter(b => b.blocks && b !== subject), under = supports(bodies);
  if (studio && plan && lowered.size) for (const b of solid) {
    if (under.has(b) || !(b.y > 0 || b.y + b.height > SEE_OVER)) continue;
    let id = plan.against.get(b);
    if (id === undefined) plan.against.set(b, id = wallAgainst({ x: b.x, z: b.z, angle: b.angle, d: b.depth }, studio)?.id ?? null);
    const w = id !== null && lowered.has(id) ? plan.walls.find(x => x.id === id) : undefined;
    // Seen from behind it goes with its wall; seen from the front only what hangs on the wall does, having nothing left to hang on.
    if (w && (inFront(w, eye) < 0 || b.y > 0)) why.set(b, 'wall');
  }
  if (subject) {
    const targets = sightTargets(subject);
    for (const b of solid) if (!why.has(b) && (holds(b, eye) || targets.some(t => crosses(b, eye, t)))) why.set(b, 'sight');
  }
  if (room) for (const b of solid) if (!why.has(b) && !insideFloor(room.floor, b.x, b.z) && sights.some(t => crosses(b, eye, t))) why.set(b, 'room');

  // What rests on a piece follows the piece at the bottom of its stack; the subject's own stack stays whole.
  const base = (b: ViewBody) => { let a = b; for (let next = under.get(a); next; next = under.get(a)) a = next; return a; };
  const kept = subject && base(subject);
  for (const b of bodies) {
    const a = base(b);
    if (a === kept) why.delete(b);
    else if (a !== b && b !== subject) { if (why.has(a)) why.set(b, 'carried'); else why.delete(b); }
  }
  return {
    walls: (plan?.walls ?? []).filter(w => lowered.has(w.id)).map(w => w.id),
    pieces: bodies.flatMap(b => why.has(b) ? [{ key: b.key, why: why.get(b)! }] : []),
  };
}
