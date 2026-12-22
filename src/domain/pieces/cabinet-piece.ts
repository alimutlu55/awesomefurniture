/** Wardrobes, chests, sideboards and kitchen units: the cabinets the editor designs and builds. Their own design (fittings,
 * fronts, Make) stays with their furniture module; as pieces in a room they follow the same rules as everything else.
 *
 * A cabinet is more than its box: a kitchen unit brings its end panels, the worktop over its run and its corner
 * installation. So a cabinet answers the shared rules' hooks (`obstruction`, `sweep`, `swing`, `fitSize`, `meetsFabric`)
 * from those solid parts (cabinet-geometry.js); moving, turning, resizing and the wording stay the base classes'. One
 * mixin gives them to the floor cabinets and the wall units alike. */
import type { Studio } from '../studio/studio';
import { furnitureModule, standsInRuns } from '../furniture/furniture';
import { knownDecors } from '../materials/decor-catalog';
import { boardFinishGroups, withBoardFinish, type ConfiguredMaterialsState, type LegacyFinish } from '../materials/configured-materials';
import type { FurnitureDesign } from '../furniture/furniture-module';
import { createCabinetGeometry } from '../geometry/cabinet-geometry';
import { studioObstacles } from '../studio/studio-obstacles';
import { cabinetPieceKind } from './piece-kinds';
import { placeNearKitchenRun } from './kitchen-placement';
import { placeCabinet, type CabinetPlaceHint } from './cabinet-placement';
import { piecePoint } from './piece-motion';
import { sizeAxes, type Piece } from './piece';
import { wallAgainst } from '../studio/scene-gaps';
import { FloorPiece } from './floor-piece';
import { HangingPiece } from './wall-piece';
import type { Aim, Body, Mobility, MoveOptions, MoveOutcome, Obstruction, PieceKey, PieceTarget, Pose, ResizeAnchor, Room, Size, SizedPose, SizeLimits } from './piece-model';
import { worktopTopAt } from '../kitchen/worktop-solids';
import { outerWidthOf } from '../wardrobe/top-reach';
import type { StudioContext } from '../catalog/studio-context';

/** A cabinet as the room sees it: the fields of the editor's cabinet that say where it is and how big. */
export interface CabinetData {
  readonly id: number; readonly x: number; readonly y?: number; readonly z: number; readonly angle: number;
  readonly state: FurnitureDesign & {
    readonly w: number; readonly d: number; readonly h: number; readonly unit?: string | undefined;
    readonly fin?: LegacyFinish | undefined; readonly materials?: ConfiguredMaterialsState | undefined;
    readonly doors?: 'none' | 'hinged' | 'glass' | undefined; readonly stands?: import('../furniture/piece-stand').PieceStand | undefined;
  };
}

/** A piece hung on its wall (piece-stand.ts: a kitchen wall unit or shelf, a hung sideboard): it moves along and up and
 * down it. A sink or hob sits on a worktop. */
export { hangsOnWall } from '../furniture/piece-stand';


const dimension = { width: 'w', depth: 'd', height: 'h' } as const;

/** The room's solids and every cabinet in it, as the cabinet collision rules see them. */
function solidsOf(studioCtx: StudioContext, room: Room) {
  const obstacles = studioObstacles(room.studio);
  return createCabinetGeometry(studioCtx, () => room.cabinets ?? [], () => obstacles);
}

/** The cabinet's solid parts against the room: what they hit, how far they slide and turn, where they fit a new size. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a mixin's constructor must take any arguments
type PieceClass = abstract new (...args: any[]) => Piece<CabinetData>;
function cabinetPiece<B extends PieceClass>(Base: B) {
  abstract class CabinetPiece extends Base {
    get key(): PieceKey { return { family: 'cabinet', id: String(this.data.id) }; }
    get noun() { return furnitureModule(this.data.state).noun; }
    get needs() { return cabinetPieceKind(this.studioCtx, this.data.state).needs; }
    /** Its guides are the editor's (scene-smart-guides), which know its kitchen run. */
    protected override get linesUp() { return false; }
    /** As wide as it stands: to its top's ends where they stand out past its sides (`outerWidthOf`), so what lines up with
     * it, measures to it or fills the gap beside it stops at them. Its own size is its carcass's (`size`). */
    body(_studio: Studio | undefined): Body {
      const c = this.data;
      return { key: this.key, noun: this.noun, blocks: true, x: c.x, y: c.y || 0, z: c.z, angle: c.angle, width: outerWidthOf(this.studioCtx, c.state as never), depth: c.state.d, height: c.state.h };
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
      return createCabinetGeometry(this.studioCtx, () => [], () => studioObstacles(room.studio)).cabinetCollides(piece.data);
    }
    /** The exact sweep of its parts: it stops where the first one touches. */
    protected override sweep(room: Room, from: Pose, to: Pose): Pose {
      return { ...solidsOf(this.studioCtx, room).safeCabinetTranslation(this.at(from).data, to), angle: this.data.angle };
    }
    protected override swing(room: Room, angle: number) { return solidsOf(this.studioCtx, room).safeCabinetRotation(this.data, angle); }
    /** Each changed size in turn: grown about its middle, or along the wall it stands against; deeper from its back. */
    protected override fitSize(room: Room, change: Partial<Size>, keep: ResizeAnchor): SizedPose | null {
      const solids = solidsOf(this.studioCtx, room);
      let next = this.data;
      for (const axis of sizeAxes) {
        const value = change[axis];
        if (value === undefined || value === next.state[dimension[axis]]) continue;
        const state = { ...next.state, [dimension[axis]]: value };
        if (axis === 'depth' && keep === 'back') {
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
/** A sink or hob: it moves as a floor piece and stands on the worktop under where it is aimed (B52); off any worktop it
 * keeps its height. */
export class WorktopPiece extends KitchenUnit {
  override readonly mobility: Mobility = 'on-worktop';
  override aim(room: Room, raw: Pose, lock: PieceTarget | null, free: boolean, tolerance?: number): Aim {
    const aimed = super.aim(room, raw, lock, free, tolerance), y = worktopTopAt(this.studioCtx, room.cabinets ?? [], aimed.pose);
    return y === undefined ? aimed : { ...aimed, pose: { ...aimed.pose, y } };
  }
  /** Onto a worktop at another height it goes over the edge, not through it: up first where the goal is higher, across
   * at the higher height, down last where it is lower. Each leg is an ordinary move (resolveMove, its sweep and checks);
   * where the climb is blocked it moves as any piece does. */
  override move(room: Room, to: Pose, options: MoveOptions = {}): MoveOutcome {
    const aimed = this.aim(room, to, options.lock ?? null, options.free ?? false, options.tolerance);
    const body = this.body(room.studio), from: Pose = { ...body, ...options.from, y: options.from?.y ?? body.y };
    const start = from.y ?? 0, goal = aimed.pose.y ?? start;
    if (Math.abs(goal - start) < 1e-6) return this.resolveMove(room, aimed, options);
    const leg = (pose: Pose, at: Pose, exact = true) => this.resolveMove(room, { pose, lock: aimed.lock, guides: aimed.guides }, { ...options, from: at, exact });
    const reached = (o: MoveOutcome, p: Pose) => !!o.value && Math.hypot(o.value.x - p.x, (o.value.y ?? 0) - (p.y ?? 0), o.value.z - p.z) < 1e-6;
    if (goal > start) {
      const raised = { ...from, y: goal }, up = leg(raised, from);
      return reached(up, raised) ? leg(aimed.pose, up.value!, options.exact) : this.resolveMove(room, aimed, options);
    }
    const level = { ...aimed.pose, y: start }, across = leg(level, from, options.exact);
    if (!reached(across, level)) return across;
    const down = leg(aimed.pose, across.value!);
    return down.value ? down : across;
  }
}

/** Kitchen wall units and shelves: cabinets hung on the wall they stand against. */
export class WallUnit extends cabinetPiece(HangingPiece<CabinetData>) {
  readonly side = 0;
  private against(studio: Studio | undefined) {
    const c = this.data;
    return wallAgainst({ x: c.x, z: c.z, angle: c.angle, d: c.state.d }, studio);
  }
  wallId(studio: Studio | undefined) { return this.against(studio)?.id ?? null; }
  offset(studio: Studio | undefined) { return this.against(studio)?.t ?? 0; }
}
