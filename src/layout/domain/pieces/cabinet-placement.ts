import { MIN_CABINET_DEPTH } from '../../../design/domain/wardrobe/cabinet-limits';
import { studioPlacementObstacles } from '../../../room/domain/studio-obstacles';
import { flushAgainst, placeAgainstWall, placeOnRoomFloor, wallSpot } from '../../../room/domain/studio/studio-placement';
import { wallFace, wallLine, type StudioWall, type WallSide } from '../../../design/domain/studio/studio';
import { roomOfWall } from '../../../room/domain/room-polygons';
import { createCabinetGeometry } from '../geometry/cabinet-geometry';
import { wallAgainst } from '../../../room/domain/scene-gaps';
import { piecePoint } from '../../../kit/domain/pieces/piece-motion';
import type { CabinetData } from './cabinet-piece';
import type { Placement, PlaceHint, Pose, Room, Size, SizeLimits } from './piece-model';
import { outerWidthOf } from '../../../furniture/domain/wardrobe/top-reach';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** How far apart two pieces stand where there is no room around them, cm. */
const OPEN_GAP = 15;
export interface CabinetPlaceHint extends PlaceHint {
  readonly specifiedSize?: { readonly [K in keyof Size]?: number | undefined } | undefined;
  readonly from?: number | undefined;
  readonly copy?: boolean | undefined;
  /** Where the piece a copy is made of stands: the copy goes beside it, then along its wall, before anywhere else. */
  readonly beside?: Pose | undefined;
  readonly fillWall?: boolean | undefined;
  /** Which face of `wallId` it goes against: its room side unless this says its back. */
  readonly side?: WallSide | undefined;
  readonly fallback?: boolean | undefined;
}

/** Searches the cabinet's legal footprints. The probe can fit its construction to the ceiling before accepting a pose. */
export function placeCabinet(studioCtx: StudioContext, room: Room, original: CabinetData, limits: SizeLimits, hint: CabinetPlaceHint): Placement | null {
  const [minW, maxW] = limits.width, [minD, maxD] = limits.depth;
  const studio = room.studio, targetWall = hint.wallId, wall = hint.fillWall, copy = hint.copy, side: WallSide = targetWall ? hint.side ?? 'front' : 'front';
  const size = { w: hint.specifiedSize?.width, d: hint.specifiedSize?.depth, from: hint.from, placementWall: wall ? undefined : targetWall, placementAlong: hint.near };
  const roomFallback = hint.fallback && !copy && !wall && size.from === undefined;
  const collision = createCabinetGeometry(studioCtx, () => room.cabinets ?? [], () => studioPlacementObstacles(studio));
  const prepare = (pose: Pose, w: number, d: number): Placement | null => {
    if (!Number.isFinite(w) || w < minW || w > maxW || !Number.isFinite(d) || d < minD || d > maxD) return null;
    const placement = { x: pose.x, y: original.y, z: pose.z, angle: pose.angle, size: { width: w, depth: d, height: original.state.h } };
    const accepted = hint.accept ? hint.accept(placement) : !collision.cabinetCollides({ ...original, ...placement, state: { ...original.state, w, d } });
    return accepted ? placement : null;
  };
  if (!Number.isFinite(original.state.w) || original.state.w < minW || original.state.w > maxW
    || !Number.isFinite(original.state.d) || original.state.d < minD || original.state.d > maxD) return null;
  const { w: ownW, d: ownD } = original.state, source = copy ? hint.beside : undefined;
  if (source) {
    // Against its side in a room, as a run of wardrobes stands; with no room, a little apart. Right first, then left.
    const step = outerWidthOf(studioCtx, original.state as never) + (studio ? 0 : OPEN_GAP);
    for (const aside of [step, -step]) {
      const result = prepare({ ...piecePoint(source, aside, 0), angle: source.angle }, ownW, ownD);
      if (result) return result;
    }
  }
  if (!studio) return targetWall || collision.cabinetCollides(original) ? null : prepare(original, ownW, ownD);
  const standing = room.bodies.filter(body => body.key.family === 'cabinet').map(body => ({ ...body, w: body.width, d: body.depth }));
  // In a plan of several rooms, the room of the wall in view: Add furniture looks for room only there, never in the next.
  const inView = roomOfWall(studio, targetWall);
  const ofRoom = (roomWall: StudioWall) => !inView || inView.walls.includes(roomWall.id);
  let found: Placement | null = null;
  function search(w: number, d: number, wallId?: string) {
    if (wallId && size.from !== undefined) {
      const pose = flushAgainst(studio!, wallId, size.from, { w, d }, side);
      return pose ? prepare(pose, w, d) : null;
    }
    placeAgainstWall(studio!, { w, d }, pose => {
      found = prepare(pose, w, d);
      return found === null;
    }, wallId, wallId !== undefined && wallId === size.placementWall ? size.placementAlong : undefined, wallId ? side : 'front');
    return found;
  }
  // No room right beside it: a copy takes the nearest free stretch of its original's own wall.
  const home = source && wallAgainst({ ...source, d: ownD }, studio);
  if (home) {
    placeAgainstWall(studio, { w: ownW, d: ownD }, pose => {
      found = prepare(pose, ownW, ownD);
      return found === null;
    }, home.id, home.t);
    if (found) return found;
  }
  // Preserve the normal default size whenever it can actually fit.
  if (!wall || copy) {
    const same = search(original.state.w, original.state.d, targetWall);
    if (same || copy) return same;
  }
  // Added from Add furniture with the wall in view taken: the piece keeps its size and stands in the middle of the room,
  // square to the wall in view and facing the person, before anything is made smaller or put on another wall.
  if (roomFallback) {
    const onFloor = floorSpot(original.state.w, original.state.d);
    if (onFloor) return onFloor;
  }
  // The wall in view (or the one asked for) first, made narrower and then shallower to fit it; then, added from Add
  // furniture, the room's other walls (in a plan of several rooms, those of the room in view), longest first, before
  // anything goes onto the open floor.
  const longest = (a: StudioWall, b: StudioWall) => (wallFace(studio, b)?.length ?? 0) - (wallFace(studio, a)?.length ?? 0);
  const groups = [studio.walls.filter(w => targetWall === undefined || w.id === targetWall).sort(longest),
    targetWall !== undefined && roomFallback ? studio.walls.filter(w => w.id !== targetWall && ofRoom(w)).sort(longest) : []];
  const depths = size.d !== undefined ? [size.d] : [...new Set([original.state.d, 55, 50, 45, 40, 35, 30, 25, 20, MIN_CABINET_DEPTH].filter(d => d <= original.state.d && d >= minD))];
  for (const walls of groups) for (const d of depths) for (const roomWall of walls) {
    const face = wallFace(studio, roomWall, side);
    if (!face) continue;
    const spot = wallSpot(studio, roomWall.id, standing, { min: size.w ?? minW, max: size.w ?? (wall ? maxW : original.state.w), depth: d }, side);
    const max = size.w ?? Math.floor(Math.min(face.length, spot?.w ?? (wall ? maxW : original.state.w)));
    const min = size.w ?? minW;
    for (let width = max; width >= min; width -= 10) {
      const result = search(width, d, roomWall.id);
      if (result) return result;
      if (size.from !== undefined) break;
    }
    if (min !== max && (max - min) % 10 !== 0) {
      const result = search(min, d, roomWall.id);
      if (result) return result;
    }
  }
  if (roomFallback) {
    // Still nowhere: a shallower piece on the open floor (a narrow space under stairs takes a shallower one).
    for (const d of depths) if (d < original.state.d) { const result = floorSpot(original.state.w, d); if (result) return result; }
  }
  return null;

  /** A spot on the open floor at this size, square to the wall in view so it faces the same way as the pieces there,
   * on the floor of the room in view. */
  function floorSpot(w: number, d: number): Placement | null {
    const viewed = studio!.walls.find(roomWall => roomWall.id === targetWall);
    const angle = viewed ? wallLine(studio!, viewed)?.angle ?? 0 : 0;
    found = null;
    placeOnRoomFloor(studio!, { w, d }, pose => {
      found = prepare(pose, w, d);
      return found === null;
    }, angle, inView?.floor);
    return found;
  }
}
