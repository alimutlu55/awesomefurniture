/** Wardrobes, chests, sideboards and kitchen units: the cabinets the editor designs and builds. Their own design (fittings,
 * fronts, Make) stays with their furniture module; as pieces in a room they follow the same rules as everything else.
 *
 * A cabinet is more than its box: a kitchen unit brings its end panels, the worktop over its run and its corner
 * installation. So a cabinet answers the shared rules' hooks (`obstruction`, `sweep`, `swing`, `fitSize`, `meetsFabric`)
 * from those solid parts (cabinet-geometry.js); moving, turning, resizing and the wording stay the base classes'. One
 * mixin gives them to the floor cabinets and the wall units alike. */
import type { ConfiguredMaterialsState } from '../../../design/domain/wardrobe/material-choices';
import type { Studio } from '../../../design/domain/studio/studio';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { type FurnitureDesign, furnitureTraits, standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import { knownDecors } from '../../../catalogue/domain/materials/decor-catalog';
import { boardFinishGroups, withBoardFinish, type LegacyFinish } from '../../../catalogue/domain/materials/configured-materials';
import { createCabinetGeometry } from '../geometry/cabinet-geometry';
import type { Mover, Solid } from '../../../room/domain/collidable';
import { extentCorners, planExtent } from '../../../furniture/domain/drawings/plan-extent';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { mm } from '../../../basics/domain/drawings/drawing';
import { studioObstacles } from './room-things';
import { cabinetPieceKind } from './piece-kinds';
import { placeNearKitchenRun, placeOnFreeWall } from './kitchen-placement';
import { placeCabinet, type CabinetPlaceHint } from './cabinet-placement';
import { piecePoint } from '../../../kit/domain/pieces/piece-motion';
import { sizeAxes, type Piece } from './piece';
import { wallAgainst } from '../../../room/domain/scene-gaps';
import { placeOnWall } from '../../../room/domain/wall-place';
import { FloorPiece } from './floor-piece';
import { HangingPiece } from './wall-piece';
import type { Aim, Body, Mobility, MoveOptions, MoveOutcome, Obstruction, PieceKey, PieceTarget, Pose, ResizeAnchor, Room, Size, SizedPose, SizeLimits } from './piece-model';
import { outerWidthOf } from '../../../furniture/domain/wardrobe/top-reach';
import { kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { nearestPlace, turnOn, worktopStand, worktopsOf } from '../kitchen/on-worktop';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** A cabinet as the room sees it: the fields of the editor's cabinet that say where it is and how big. */
export interface CabinetData {
  readonly id: number; readonly x: number; readonly y?: number; readonly z: number; readonly angle: number;
  /** The wall it stands against, where that is worked out already (a placed piece): an end panel's is its cabinet's. */
  readonly wall?: string | null | undefined;
  readonly state: FurnitureDesign & {
    readonly w: number; readonly d: number; readonly h: number; readonly unit?: string | undefined;
    readonly fin?: LegacyFinish | undefined; readonly materials?: ConfiguredMaterialsState | undefined;
    readonly doors?: 'none' | 'hinged' | 'glass' | undefined; readonly stands?: import('../../../design/domain/furniture/piece-stand').PieceStand | undefined;
  };
}

/** A piece hung on its wall (piece-stand.ts: a kitchen wall unit or shelf, a hung sideboard): it moves along and up and
 * down it. A sink or hob sits on a worktop. */
export { hangsOnWall } from '../../../design/domain/furniture/piece-stand';


const dimension = { width: 'w', depth: 'd', height: 'h' } as const;

/** What pieces standing free are in a row with: those turned the same way with their backs in one line. */
export const freeRow = (p: Pick<CabinetData, 'x' | 'z' | 'angle'> & { readonly state: { readonly d: number } }) => {
  const { v } = unitAxes(p.angle);
  return `run:${mm(p.angle)}:${mm(p.x * v.x + p.z * v.z + p.state.d / 2)}`;
};

/** The room's solids and every cabinet in it, as the cabinet collision rules see them. */
function solidsOf(studioCtx: StudioContext, room: Room) {
  const obstacles = studioObstacles(studioCtx, room.studio);
  return createCabinetGeometry(studioCtx, () => room.cabinets ?? [], () => obstacles);
}

/** The cabinet's solid parts against the room: what they hit, how far they slide and turn, where they fit a new size. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a mixin's constructor must take any arguments
type PieceClass = abstract new (...args: any[]) => Piece<CabinetData>;
function cabinetPiece<B extends PieceClass>(Base: B) {
  abstract class CabinetPiece extends Base {
    get key(): PieceKey { return { family: 'cabinet', id: String(this.data.id) }; }
    get noun() { return furnitureTraits(this.data.state).noun; }
    get needs() { return cabinetPieceKind(this.studioCtx, this.data.state).needs; }
    /** Its guides are the editor's (scene-smart-guides), which know its kitchen run. */
    protected override get linesUp() { return false; }
    /** As wide as it stands: to its top's ends where they stand out past its sides (`outerWidthOf`), so what lines up with
     * it, measures to it or fills the gap beside it stops at them. Its own size is its carcass's (`size`). */
    body(_studio: Studio | undefined): Body {
      const c = this.data;
      return { key: this.key, noun: this.noun, blocks: true, x: c.x, y: c.y || 0, z: c.z, angle: c.angle, width: outerWidthOf(this.studioCtx, c.state as never), depth: c.state.d, height: c.state.h };
    }
    /** To a front and to a person it goes to its top's front edge too; a piece is kept off its sides alone (`topSolids`). */
    override solids(mover: Mover, studio: Studio | undefined): readonly Solid[] {
      const body = this.body(studio), { state } = this.data;
      if (mover === 'piece' || !this.stops(mover, body)) return super.solids(mover, studio);
      return [{ ...this.walkedPast(body, studio), points: extentCorners(this.data, planExtent(this.studioCtx, state as never)), bottom: body.y, top: body.y + body.height }];
    }
    protected override walkedPast(body: Body, studio: Studio | undefined) {
      const { wall = this.against(studio)?.id ?? null } = this.data;
      return { facing: unitAxes(body.angle).v, row: wall ?? freeRow(this.data), endsAtWall: wall !== null };
    }
    protected against(studio: Studio | undefined) {
      const c = this.data;
      return wallAgainst({ x: c.x, z: c.z, angle: c.angle, d: c.state.d }, studio);
    }
    override size(_room: Room): Size { const s = this.data.state; return { width: s.w, depth: s.d, height: s.h }; }
    limits(): SizeLimits {
      const s = furnitureModule(this.data.state).sizes(this.studioCtx, this.data.state as never);
      return { width: [s.w[0], s.w[1]], depth: [s.d[0], s.d[1]], height: [s.h[0], s.h[1]] };
    }
    withPose(pose: Pose, size?: Size): CabinetData {
      const c = this.data, state = size ? { ...c.state, w: size.width, d: size.depth, h: size.height } : c.state;
      return { ...c, x: pose.x, y: pose.y ?? c.y ?? 0, z: pose.z, angle: pose.angle, state };
    }
    /** Its board zones, each with the decors `withFinish` takes: the installed items (B19), as `withBoardFinish` finds
     * them. No caller offers these as a business's choices (the Finish panel reads the business's offer); the room asks
     * only whether there are any (B78). */
    override finishGroups() { return boardFinishGroups(this.data.state, knownDecors(this.studioCtx)); }
    override withFinish(group: string, id: string) {
      const state = withBoardFinish(this.studioCtx, this.data.state, group, id);
      return state ? { ...this.data, state } : null;
    }
    /** Where its kind goes: against a wall, as wide and deep as fits, else on the room's floor. */
    override place(room: Room, hint: CabinetPlaceHint = {}) { return placeCabinet(this.studioCtx, room, this.data, this.limits(), hint); }
    placeNear<T extends CabinetData>(room: Room, candidate: T, anchor: CabinetData, fits: (piece: T) => boolean) {
      return placeNearKitchenRun(this.studioCtx, room, candidate, anchor, fits);
    }
    placeOnFreeWall<T extends CabinetData>(room: Room, candidate: T, fits: (piece: T) => boolean, view?: Parameters<typeof placeOnFreeWall>[4]) {
      return placeOnFreeWall(this.studioCtx, room, candidate, fits, view);
    }

    override obstruction(room: Room): Obstruction | null {
      const hit = solidsOf(this.studioCtx, room).cabinetHit(this.data);
      if (!hit) return null;
      const id = String(hit.id);
      if (id.startsWith('wall:')) return { what: 'wall' };
      if (id.startsWith('shape:')) return { what: 'shape' };
      if (id.startsWith('opening:')) return { what: 'doorway' };
      if (id.startsWith('worktop:')) return { what: 'piece', other: null, part: 'worktop' };
      const key = id.startsWith('fixture:') ? { family: 'fixture', id: id.slice(8) } : id.startsWith('furnishing:') ? { family: 'furnishing', id: id.slice(11) }
        : { family: 'cabinet', id: String('ownerId' in hit && hit.ownerId !== undefined ? hit.ownerId : hit.id) };
      const other = room.bodies.find(b => b.key.family === key.family && b.key.id === key.id) ?? null;
      return { what: 'piece', other, ...(other || key.family !== 'cabinet' ? {} : { part: 'installation parts' }) };
    }
    protected override meetsFabric(room: Room, piece: this) {
      return createCabinetGeometry(this.studioCtx, () => [], () => studioObstacles(this.studioCtx, room.studio)).cabinetCollides(piece.data);
    }
    /** The exact sweep of its parts: it stops where the first one touches. */
    protected override sweep(room: Room, from: Pose, to: Pose): Pose {
      return { ...solidsOf(this.studioCtx, room).safeCabinetTranslation(this.at(from).data, to), angle: this.data.angle };
    }
    protected override swing(room: Room, angle: number) { return solidsOf(this.studioCtx, room).safeCabinetRotation(this.data, angle); }
    /** Each changed size in turn: grown about its middle, or along the wall it stands against; deeper from its back. A piece
     * whose back is on a wall is made shallower from its front: its back never comes off the wall. */
    protected override fitSize(room: Room, change: Partial<Size>, keep: ResizeAnchor): SizedPose | null {
      const solids = solidsOf(this.studioCtx, room);
      let next = this.data;
      for (const axis of sizeAxes) {
        const value = change[axis];
        if (value === undefined || value === next.state[dimension[axis]]) continue;
        const state = { ...next.state, [dimension[axis]]: value };
        const onWall = axis === 'depth' && value < next.state.d && placeOnWall(room.studio, { x: next.x, z: next.z, angle: next.angle, w: next.state.w, d: next.state.d }).against !== null;
        if (onWall || axis === 'depth' && keep === 'back') {
          const candidate = { ...next, ...piecePoint(next, 0, (value - next.state.d) / 2), state };
          if (solids.cabinetCollides(candidate)) return null;
          next = candidate;
          continue;
        }
        const pose = solids.cabinetResizePose(next, dimension[axis], value, standsInRuns(next.state));
        if (!pose) return null;
        next = { ...next, ...pose, state };
      }
      const { x, y, z, angle, state } = next;
      return { x, y: y ?? 0, z, angle, width: state.w, depth: state.d, height: state.h };
    }
  }
  return CabinetPiece;
}

export class Cabinet extends cabinetPiece(FloorPiece<CabinetData>) {}
/** Kitchen base and tall units: cabinets that join a run under one worktop. */
export class KitchenUnit extends Cabinet {}
/** A sink or hob: it slides along the worktops of the kitchen, with board all round it (on-worktop.ts), and goes from one to
 * another where it is taken over it; dragged off, it stays at the nearest place on one. It never stands in the way of that:
 * only one saved off its worktop, with no worktop to go to, moves as a floor piece does. */
export class WorktopPiece extends KitchenUnit {
  override readonly mobility: Mobility = 'on-worktop';
  /** The nearest place on a worktop to `pose`, facing `turn` from the way the worktop does (as it faces now). */
  private standing(room: Room, pose: Pick<Pose, 'x' | 'z'>, data = this.data, turn?: number): Pose | null {
    const units = room.cabinets ?? [], tops = worktopsOf(this.studioCtx, units);
    const place = nearestPlace(tops, { ...data, x: pose.x, z: pose.z }, units, { turn: turn ?? turnOn(tops, this.data) });
    return place && { x: place.x, y: place.y, z: place.z, angle: place.angle };
  }
  override aim(room: Room, raw: Pose, lock: PieceTarget | null, free: boolean, tolerance?: number): Aim {
    const pose = this.standing(room, raw);
    return pose ? { pose, lock: null, guides: [] } : super.aim(room, raw, lock, free, tolerance);
  }
  override move(room: Room, to: Pose, options: MoveOptions = {}): MoveOutcome {
    const pose = this.standing(room, to), refused = options.problem ?? ((at: Pose) => this.obstruction(room) ? null : this.positionProblem(room, at));
    if (!pose) return super.move(room, to, options);
    const reason = refused(pose);
    return reason ? { value: null, reason, lock: null, guides: [] } : { value: pose, lock: null, guides: [] };
  }
  /** Turned on its worktop where it fits turned like that; else the way of the two along the worktop nearer to it. */
  override turnTo(room: Room, angle: number, from: Pick<Pose, 'x' | 'z'> | null = null): Pose {
    const units = room.cabinets ?? [], tops = worktopsOf(this.studioCtx, units), { top } = worktopStand(tops, this.data);
    if (!top) return super.turnTo(room, angle, from);
    const { x, z } = from ?? this.data, place = nearestPlace([top], { ...this.data, x, z }, units, { turn: angle - top.angle });
    const { x: atX, y, z: atZ, angle: turn } = place ?? this.body(room.studio);
    return { x: atX, y, z: atZ, angle: turn };
  }
  protected override fitSize(room: Room, change: Partial<Size>, keep: ResizeAnchor): SizedPose | null {
    const size = { ...this.size(room), ...change }, data = this.withPose({ ...this.data, y: this.data.y ?? 0 }, size), pose = this.standing(room, data, data);
    const { top } = worktopStand(worktopsOf(this.studioCtx, room.cabinets ?? []), this.data);
    return pose ? { ...size, ...pose, y: pose.y ?? 0 } : top ? null : super.fitSize(room, change, keep);
  }
  override sayRefused(change: string, hit: Obstruction): string {
    return hit.what === 'piece' && !hit.other ? `No worktop has room for a ${kitchenUnit(this.data.state.unit).name.toLowerCase()} of that size.` : super.sayRefused(change, hit);
  }
}

/** Kitchen wall units and shelves: cabinets hung on the wall they stand against. */
export class WallUnit extends cabinetPiece(HangingPiece<CabinetData>) {
  readonly side = 0;
  wallId(studio: Studio | undefined) { return this.against(studio)?.id ?? null; }
  offset(studio: Studio | undefined) { return this.against(studio)?.t ?? 0; }
}
