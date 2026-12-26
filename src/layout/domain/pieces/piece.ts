/**
 * The abstract piece: what every piece in a room does, written once. Its body in the room, the collision rule (walls,
 * shapes standing on the floor, doorways, every other piece) and how it is worded, moving as far as the room allows and
 * sliding along what stops it, turning about its middle, resizing within its limits, the gaps around it and where a copy
 * goes. Concrete kinds (furnishing-piece.ts, fixture-piece.ts, cabinet-piece.ts) only say what they are; a kind whose
 * solid parts are more than its box (a cabinet's worktop and end panels) says how they meet the room through the
 * `obstruction`, `sweep`, `swing` and `fitSize` hooks, never by writing its own move, turn or resize.
 */
import type { Studio } from '../../../design/domain/studio/studio';
import { wallLine } from '../../../design/domain/studio/studio';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { beforeBoxContact, boxesOverlap, firstBoxContact } from '../../../basics/domain/geometry/box-collision';
import { gapsAround, type PlacedBox } from '../../../room/domain/scene-gaps';
import { boxSolid, type Collidable, type Mover, type Solid } from '../../../room/domain/collidable';
import { groundedShapes, wallObstacles } from '../../../room/domain/room-fabric';
import type { Obstacle } from '../../../room/domain/studio-obstacles';
import { placeAgainstWall, placeOnRoomFloor, pushOutOfWalls } from '../../../room/domain/studio/studio-placement';
import { isWallUtility } from '../../../design/domain/studio/wall-utilities';
import { furthestValid, piecePoint, steadyLine } from '../../../kit/domain/pieces/piece-motion';
import { sameKey } from './piece-model';
import type {
  Aim, Body, Capabilities, Duplicable, Finishable, Measurable, Mobility, MoveOptions, MoveOutcome, Needs, Obstruction, Outcome,
  PieceFinishGroup, PieceGap, PieceKey, PieceType, Placeable, PlaceHint, Placement, Pose, Resizable, ResizeAnchor, Room, Size, SizedPose, SizeLimits, Typed,
} from './piece-model';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** A body in the collision rules' box form. */
export const bodyObstacle = (b: Body): Obstacle => ({ id: b.key.family + ':' + b.key.id, x: b.x, y: b.y, z: b.z, angle: b.angle, state: { w: b.width, d: b.depth, h: b.height } });
/** A body as the measuring rule's box, under a number of the caller's choosing. */
export const bodyBox = (b: Body, id: number): PlacedBox => ({ id, x: b.x, z: b.z, y: b.y, angle: b.angle, w: b.width, d: b.depth, h: Math.max(b.height, 1) });
/** Shrunk a little: a piece standing flush against a wall or a neighbour touches it, which is fine. */
const shrink = (o: Obstacle): Obstacle => ({ ...o, y: o.y + .05, state: { w: o.state.w - .2, d: o.state.d - .2, h: Math.max(.05, o.state.h - .1) } });
export const sizeAxes = ['width', 'depth', 'height'] as const;
export const roundPiece = (value: number) => Math.round(value * 10) / 10;
/** Defaults are stored by absence in the saved data. */
export function changePieceLook<D extends object>(data: D, look: Partial<D>): D {
  const next: D = { ...data, ...look };
  for (const key of Object.keys(look) as (keyof D)[]) if (look[key] === undefined) delete next[key];
  return next;
}

const overlaps = boxesOverlap;

/** The floor a person walks through at each door and archway: as wide as it, 50 cm into the room. */
export function doorways(studio: Studio): Obstacle[] {
  return studio.openings.flatMap(o => {
    const w = studio.walls.find(x => x.id === o.wall), line = w && wallLine(studio, w);
    if (!w || !line || isWallUtility(o.kind) || o.kind === 'window' || o.sill > 1) return [];
    const depth = 50, off = w.thickness / 2 + depth / 2;
    return [{ id: 'doorway:' + o.id, x: line.a.x + line.ux * o.offset + line.nx * off, y: 0, z: line.a.z + line.uz * o.offset + line.nz * off,
      angle: line.angle, state: { w: o.width, d: depth, h: o.height } }];
  });
}

export { steadyLine };

export abstract class Piece<D> implements Placeable, Collidable, Measurable, Resizable, Duplicable, Typed<D>, Finishable<D> {
  /** `studioCtx`: the studio's items, for what the piece is made of (a cabinet's sizes, finishes and run). */
  constructor(readonly studioCtx: StudioContext, readonly data: D) {}
  abstract readonly key: PieceKey;
  /** Lowercase noun for messages: "bed", "toilet". */
  abstract readonly noun: string;
  abstract readonly needs: Needs;
  abstract readonly mobility: Mobility;
  abstract body(studio: Studio | undefined): Body;
  abstract limits(): SizeLimits;
  /** Its data standing at `pose`, at `size` when given. */
  abstract withPose(pose: Pose, size?: Size): D;
  /** The same kind of piece over other data. */
  protected copy(data: D): this { return new (this.constructor as new (studioCtx: StudioContext, data: D) => this)(this.studioCtx, data); }
  /** The same piece standing at `pose`: what every rule checks before a move, turn or resize is taken. */
  at(pose: Pose, size?: Size): this { return this.copy(this.withPose(pose, size)); }
  size(room: Room): Size {
    const { width, depth, height } = this.body(room.studio);
    return { width, depth, height };
  }
  types(): readonly PieceType[] { return []; }
  withType(_id: string): D | null { return null; }
  finishGroups(): readonly PieceFinishGroup[] { return []; }
  withFinish(_group: string, _id: string): D | null { return null; }

  /** In other pieces' way. A rug is not. */
  get blocks() { return true; }
  /** What of it is in the way of `mover`: its box in the room. */
  solids(mover: Mover, studio: Studio | undefined): readonly Solid[] {
    const body = this.body(studio);
    return this.stops(mover, body) ? [boxSolid(bodyObstacle(body), mover === 'person' ? this.walkedPast(body, studio) : {})] : [];
  }
  /** Whether it is in the way of `mover`, standing as `body`. A person walks under what hangs. */
  protected stops(mover: Mover, body: Body) { return this.blocks && (mover !== 'person' || body.y < .5); }
  /** What it is to who walks past it. */
  protected walkedPast(body: Body, _studio: Studio | undefined): Pick<Solid, 'facing' | 'row' | 'endsAtWall'> { return { facing: unitAxes(body.angle).v, endsAtWall: true }; }
  /** Its collision rule checks the doorways too (a fixture checks the doors on its own wall itself). */
  protected get keepsDoorwaysClear() { return true; }
  /** Lined up by the rules here while it is moved: squared against a wall, centred on a window. A rug goes where it is
   * put; a cabinet is lined up by the editor's guides, which know its kitchen run. */
  protected get linesUp() { return true; }
  /** The pieces it may not run into. */
  protected collidesWith(other: Body) { return other.blocks; }

  get capabilities(): Capabilities {
    return { mobility: this.mobility, turnable: false, typed: this.types().length > 1, resizable: true, finishable: this.finishGroups().length > 0, duplicable: true };
  }

  protected collisionBox(body: Body) { return shrink(bodyObstacle(body)); }

  /** What stops it where it is, the walls first: a wall, a shape standing on the floor, a doorway, another piece. */
  obstruction(room: Room): Obstruction | null {
    const studio = room.studio, me = this.collisionBox(this.body(studio));
    if (studio && wallObstacles(studio).some(o => overlaps(me, o))) return { what: 'wall' };
    if (!this.blocks) return null;
    if (studio && groundedShapes(studio).some(o => overlaps(me, o))) return { what: 'shape' };
    if (studio && this.keepsDoorwaysClear && doorways(studio).some(o => overlaps(me, o))) return { what: 'doorway' };
    return this.pieceHit(room);
  }

  /** The other piece it runs into, if any. */
  protected pieceHit(room: Room): Obstruction | null {
    const me = this.collisionBox(this.body(room.studio));
    const other = room.bodies.find(b => !sameKey(b.key, this.key) && this.collidesWith(b) && overlaps(me, shrink(bodyObstacle(b))));
    return other ? { what: 'piece', other } : null;
  }

  /** An obstruction worded as what to do about it, with this piece's name and the other's. */
  say(hit: Obstruction): string {
    if (hit.what === 'rule') return hit.reason;
    if (hit.what !== 'piece') return hit.what === 'wall' ? `The ${this.noun} runs into a wall. Move it into the room.`
      : hit.what === 'shape' ? `The ${this.noun} runs into a pillar or boxing. Move it.` : `The ${this.noun} stands in a doorway. Move it.`;
    const name = hit.other?.noun ?? hit.part;
    return `The ${this.noun} runs into ${name ? 'the ' + name : 'another piece'}. Move one of them.`;
  }

  /** An edit (`change`: "That size", "That shape") refused because of `hit`, worded for the person who asked for it. */
  sayRefused(change: string, hit: Obstruction): string {
    if (hit.what === 'rule') return hit.reason;
    if (hit.what === 'wall') return change + ' would go through a wall of the room.';
    if (hit.what !== 'piece') return change + (hit.what === 'shape' ? ' would run into a pillar or boxing.' : ' would stand in a doorway.') + ' Move it first.';
    const name = hit.other?.noun ?? hit.part;
    return change + ` would run into ${name ? 'the ' + name : 'another piece'}. Move it first.`;
  }

  /** Why it cannot be where it is, worded as what to do about it. */
  clashes(room: Room): string[] {
    const hit = this.obstruction(room);
    return hit ? [this.say(hit)] : [];
  }
  /** Why it runs into another piece of the room, if it does: the rule the room checks across its own pieces. */
  meets(room: Room): string[] {
    const hit = this.pieceHit(room);
    return hit ? [this.say(hit)] : [];
  }

  protected positionProblem(room: Room, pose: Pose, size?: Size): string | null {
    const body = this.body(room.studio);
    return this.at({ ...pose, y: pose.y ?? body.y }, size).clashes(room)[0] ?? null;
  }

  protected accepts(room: Room, placement: Placement, hint: PlaceHint) {
    return hint.accept ? hint.accept(placement) : !this.positionProblem(room, placement, placement.size);
  }

  place(room: Room, hint: PlaceHint = {}): Placement | null {
    const body = this.body(room.studio), size = this.size(room), footprint = { w: size.width, d: size.depth };
    const at = (pose: Pose): Placement => ({ x: pose.x, y: body.y, z: pose.z, angle: pose.angle, size });
    const collides = (pose: Pose) => !this.accepts(room, at(pose), hint);
    const studio = room.studio;
    if (!studio) return collides(body) ? null : at(body);
    const pose = placeAgainstWall(studio, footprint, collides, hint.wallId, hint.near)
      ?? (!hint.wallId ? placeOnRoomFloor(studio, footprint, collides, body.angle) : null);
    return pose ? at(pose) : null;
  }

  /** Where it goes when added with no place asked for: on the room's floor, as near the room's middle as its walls allow,
   * inside them (the middle of an L-shaped room can lie outside it). Only the walls are asked, never the other pieces: it
   * may stand over another piece, and the person moves it. `within`: only that room's floor (the room in view of a plan
   * of several). Null with no room or no floor that holds it. */
  inRoomMiddle(room: Room, within?: readonly { x: number; z: number }[]): Placement | null {
    const studio = room.studio;
    if (!studio) return null;
    const body = this.body(studio), size = this.size(room);
    const pose = placeOnRoomFloor(studio, { w: size.width, d: size.depth }, p => this.meetsFabric(room, this.at({ ...p, y: body.y })), 0, within);
    return pose ? { x: pose.x, y: body.y, z: pose.z, angle: pose.angle, size } : null;
  }

  // Motion. The rules are here; the hooks say only how far its solid parts can go.

  /** The boxes it may not pass through, each with what it is: the walls and, when it blocks, the shapes, doorways and
   * other pieces. */
  private fixedBoxes(room: Room): (Obstacle & { hit: Obstruction })[] {
    const studio = room.studio, tag = (hit: Obstruction) => (o: Obstacle) => ({ ...o, hit });
    const out = studio ? wallObstacles(studio).map(tag({ what: 'wall' })) : [];
    if (!this.blocks) return out;
    if (studio) out.push(...groundedShapes(studio).map(tag({ what: 'shape' })), ...(this.keepsDoorwaysClear ? doorways(studio).map(tag({ what: 'doorway' })) : []));
    out.push(...room.bodies.filter(b => !sameKey(b.key, this.key) && this.collidesWith(b)).map(b => ({ ...shrink(bodyObstacle(b)), hit: { what: 'piece', other: b } as Obstruction })));
    return out;
  }

  /** The first box its path from `from` to `to` touches, and how far along the path that is. */
  protected contact(room: Room, from: Pose, to: Pose) {
    const y = from.y ?? 0, delta = { x: to.x - from.x, y: (to.y ?? y) - y, z: to.z - from.z };
    const moving = this.collisionBox({ ...this.body(room.studio), ...from, y, angle: to.angle });
    const hit = firstBoxContact([moving], this.fixedBoxes(room), delta);
    return { stop: beforeBoxContact(hit?.fraction ?? 1), hit: hit?.obstacle.hit ?? null };
  }

  /** How far it goes from `from` towards `to` in a straight line before it would break a rule: it stops at the first
   * box its path touches, so a long drag never jumps through a wall, then backs off while any other rule is broken. */
  protected sweep(room: Room, from: Pose, to: Pose, valid: (pose: Pose) => boolean): Pose | null {
    const y = from.y ?? 0, { stop } = this.contact(room, from, to);
    const at = (t: number): Pose => ({ x: from.x + (to.x - from.x) * t, y: y + ((to.y ?? y) - y) * t, z: from.z + (to.z - from.z) * t, angle: to.angle });
    const end = at(stop);
    return valid(end) ? end : furthestValid(t => at(t * stop), valid).room;
  }

  /** How far it turns about its middle towards `angle`, the short way, before it would break a rule. */
  protected swing(room: Room, angle: number): number {
    const b = this.body(room.studio), delta = ((angle - b.angle) % 360 + 540) % 360 - 180;
    const turned = furthestValid(t => ({ x: b.x, y: b.y, z: b.z, angle: b.angle + delta * t }), p => !this.positionProblem(room, p)).room;
    return (((turned?.angle ?? b.angle) % 360) + 360) % 360;
  }

  /** Its parts touching the room's own fabric at `piece`'s pose (the walls): what a turn slides it out of. */
  protected meetsFabric(room: Room, piece: this): boolean {
    const studio = room.studio, me = piece.collisionBox(piece.body(studio));
    return !!studio && wallObstacles(studio).some(o => overlaps(me, o));
  }

  /** Moves it towards `to.pose` as far as the room allows. A gesture that is stopped slides along what stopped it
   * (keeping its x, its z or its height); `exact` (a typed number) goes in a straight line only. */
  protected resolveMove(room: Room, to: Aim, options: MoveOptions): MoveOutcome {
    const body = this.body(room.studio), from: Pose = { ...body, ...options.from, y: options.from?.y ?? body.y };
    const problem = options.problem ?? ((pose: Pose) => this.positionProblem(room, pose));
    const goal: Pose = { ...to.pose, y: to.pose.y ?? from.y };
    const ways = options.exact ? [goal] : [goal, { ...goal, z: from.z }, { ...goal, x: from.x }, { ...goal, x: from.x, z: from.z }, { ...goal, y: from.y }];
    const travel = (p: Pose) => Math.hypot(p.x - from.x, (p.y ?? 0) - (from.y ?? 0), p.z - from.z);
    let best: Pose | null = null;
    for (const way of ways) {
      const reached = this.sweep(room, from, way, pose => !problem(pose));
      if (reached && (!best || travel(reached) > travel(best) + .01)) best = reached;
    }
    const value = best && (!options.problem || !options.problem(best)) ? best : null;
    const whole = !!value && Math.hypot(value.x - goal.x, (value.y ?? 0) - (goal.y ?? 0), value.z - goal.z) < 1e-6;
    if (whole) return { value, lock: to.lock, guides: to.guides };
    // Where the goal itself is clear, the reason is what stood in the way.
    const stopped = this.contact(room, from, goal).hit, reason = problem(goal) ?? (stopped ? this.say(stopped) : undefined);
    return { value, ...(reason ? { reason } : {}), lock: to.lock, guides: [] };
  }

  /** Turned about its middle to `angle`. From `from` (where a turn began), a piece against a wall slides straight out of
   * the walls it would cut into, the shortest way, and comes back to `from` when turned back; otherwise, or when
   * something else is in the way, it turns as far as it is free to. */
  turnTo(room: Room, angle: number, from: Pick<Pose, 'x' | 'z'> | null = null): Pose {
    const b = this.body(room.studio), studio = room.studio;
    if (studio && from) {
      const pushed = pushOutOfWalls(studio, { x: from.x, z: from.z, angle }, { w: b.width, d: b.depth }, p => this.meetsFabric(room, this.at({ ...p, y: b.y })));
      if (pushed && !this.positionProblem(room, { ...pushed, y: b.y })) return { ...pushed, y: b.y };
    }
    return { x: b.x, y: b.y, z: b.z, angle: this.swing(room, angle) };
  }

  protected sizeAt(room: Room, change: Partial<Size>, keep: ResizeAnchor): SizedPose {
    const body = this.body(room.studio), size = { ...this.size(room), ...change };
    const at = piecePoint(body, 0, keep === 'back' ? (size.depth - this.size(room).depth) / 2 : 0);
    return { ...size, ...at, y: body.y, angle: body.angle };
  }

  /** Where it stands at the new size, or null when that size does not fit: grown about its middle, or forward from its back. */
  protected fitSize(room: Room, change: Partial<Size>, keep: ResizeAnchor): SizedPose | null {
    const next = this.sizeAt(room, change, keep);
    return this.positionProblem(room, next, next) ? null : next;
  }

  resize(room: Room, change: Partial<Size>, keep: ResizeAnchor = 'middle'): Outcome<SizedPose> {
    const wanted = { ...this.size(room), ...change }, limits = this.limits();
    const bad = sizeAxes.find(axis => change[axis] !== undefined && (!Number.isFinite(wanted[axis]) || wanted[axis] < limits[axis][0] - .01 || wanted[axis] > limits[axis][1] + .01));
    if (bad) return { value: null, reason: `The ${this.noun}'s ${bad} must be ${limits[bad][0]}–${limits[bad][1]} cm.` };
    const next = this.fitSize(room, change, keep);
    if (next) return { value: next };
    const tried = this.sizeAt(room, change, keep);
    return { value: null, reason: this.positionProblem(room, tried, tried) ?? `That size runs into another piece or the room.` };
  }

  /** The free floor on each side to the walls and every other piece, from the middle of each side, short where it is
   * less than a person needs (in front of a desk, beside and at the foot of a bed). */
  gaps(room: Room, { includeWalls = true, includeContact = false } = {}): PieceGap[] {
    const b = this.body(room.studio), others = room.bodies.filter(o => o.blocks && !sameKey(o.key, this.key)).map((o, i) => bodyBox(o, -1 - i));
    const walls = includeWalls ? room.studio : undefined;
    return gapsAround(bodyBox(b, 0), others, walls, ['left', 'right', 'front', 'back']).filter(g => (includeContact || g.distance > .5) && g.distance < 400).flatMap(g => {
      const line = steadyLine(b, g.side, g.distance), side = g.side as PieceGap['side'];
      if (!line) return [];
      const need = side === 'front' ? this.needs.front : side === 'left' || side === 'right' ? this.needs.sides : 0;
      return [{ side, distance: g.distance, ...line, short: need > 0 && g.distance < need }];
    });
  }

  copyPose(room: Room, hint: PlaceHint = {}): Pose | null {
    const size = this.size(room);
    return this.copyPoses(room).find(pose => this.accepts(room, { ...pose, size }, hint)) ?? this.copyFallback(room, hint);
  }

  protected copyFallback(room: Room, hint: PlaceHint): Placement | null { return this.place(room, hint); }

  /** Where a copy may go, nearest first: beside it on its right, on its left, in front, behind. */
  copyPoses(room: Room): Pose[] {
    const b = this.body(room.studio);
    return ([[b.width + 5, 0], [-b.width - 5, 0], [0, b.depth + 5], [0, -b.depth - 5]] as const).map(([s, t]) => ({ ...piecePoint(b, s, t), angle: b.angle }));
  }
}
