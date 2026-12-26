import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { hungAt } from '../../../furniture/domain/catalog/suited-height';
import { fittingFit } from '../../../furniture/domain/fitting-fit';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { createCabinetGeometry } from '../geometry/cabinet-geometry.js';
import { wallAgainst } from '../../../room/domain/scene-gaps';
import type { Studio } from '../../../design/domain/studio/studio';
import { ceilingClearance } from '../studio/studio-clearance';
import { studioObstacles } from '../pieces/room-things';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { resolveShape } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { holdsHood } from '../../../design/domain/kitchen/hob-kinds';
import { type Hob, type HoodUnit, hobUnder, leastHoodGap } from './hood-over-hob';
import { type Pose, type UnitPose, sameAngle } from '../../../furniture/domain/kitchen/kitchen-runs';
import { unitHangsOnWall, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';

/**
 * Where a cooker hood goes over a hob (hood-over-hob.ts says what is over what): for a new one, for one Design check puts
 * right, and whether one that goes along with its hob has room there. Centimetres.
 */
export interface HoodRoom { readonly units: readonly HoodUnit[]; readonly studio?: Studio | undefined }

/** Hoods come in whole steps this wide. */
const WIDTH_STEP = 5;
/** How far away along the wall a wall cabinet still hangs beside a hood: one cabinet's width. */
const BESIDE = 60;
const EPS = .01;

/** Whether a piece has room where it hangs: nothing in its way, under the ceiling. */
export function hasRoomAt(studioCtx: StudioContext, { units, studio }: HoodRoom, piece: HoodUnit): boolean {
  return !createCabinetGeometry(studioCtx, () => units, () => studioObstacles(studioCtx, studio)).cabinetCollides(piece)
    && !ceilingClearance(studio, { ...piece, w: piece.state.w, d: piece.state.d })(resolveShape(studioCtx, piece.state));
}

/** The hobs with no hood over them, the one a new hood is for first: on a worktop against a wall before one in the room,
 * then the nearest to `near` (the selected unit). */
export function hobsWithoutHood(room: HoodRoom, hobs: readonly Hob[], near?: { readonly x: number; readonly z: number } | null): Hob[] {
  const covered = new Set(room.units.filter(unit => holdsHood(unit.state)).map(hood => hobUnder(hobs, hood)?.hob.key));
  const rate = ({ at }: Hob) => [wallAgainst({ ...at, d: 0 }, room.studio) ? 0 : 1, near ? Math.hypot(at.x - near.x, at.z - near.z) : 0] as const;
  return hobs.filter(hob => !covered.has(hob.key)).sort((a, b) => rate(a)[0] - rate(b)[0] || rate(a)[1] - rate(b)[1]);
}

/** The hob a hood that hangs there already belongs to: the one it hangs over, else the nearest with none. */
export function hobFor(room: HoodRoom, hobs: readonly Hob[], hood: HoodUnit): Hob | null {
  const near = (hob: Hob) => Math.hypot(hob.at.x - hood.x, hob.at.z - hood.z);
  return hobUnder(hobs, hood)?.hob ?? hobsWithoutHood({ ...room, units: room.units.filter(unit => unit.id !== hood.id) }, hobs).sort((a, b) => near(a) - near(b))[0] ?? null;
}

/** How wide a hood over this hob is: as wide as the hob, else the next size up it can be; the widest where none is as wide. */
export function hoodWidth(studioCtx: StudioContext, hood: EditorDesign, hob: Hob): number {
  const { w: [least, most] } = furnitureModule(hood).sizes(studioCtx, hood) as { readonly w: readonly [number, number] };
  const can = (w: number) => w >= least - EPS && w <= most + EPS && hood.secs.slice(0, hood.n).every((items, bay) => items.every(item => fittingFit(studioCtx, { ...hood, w }, item.k, bay).ok));
  const widths = Array.from({ length: Math.floor(most / WIDTH_STEP) + 1 }, (_, i) => i * WIDTH_STEP).filter(can);
  return widths.find(w => w >= hob.width - EPS) ?? widths.at(-1) ?? hood.w;
}

/** The wall cabinets on the same wall as the hob, over it or to the side of it. */
const wallUnits = (room: HoodRoom, hob: Hob, hood: Pick<UnitPose, 'id'>) => room.units.filter(unit => {
  if (unit.id === hood.id || !unitHangsOnWall(kitchenUnit(unit.state.unit)) || unit.state.product !== 'kitchen' || !sameAngle(unit.angle, hob.at.angle)) return false;
  const { v } = unitAxes(hob.at.angle), out = (unit.x - hob.at.x) * v.x + (unit.z - hob.at.z) * v.z - unit.state.d / 2;
  return out < hob.out && out > -hob.out && unit.y > hob.at.y;
});
const alongFrom = (hob: Hob, unit: UnitPose) => { const { u } = unitAxes(hob.at.angle); return (unit.x - hob.at.x) * u.x + (unit.z - hob.at.z) * u.z; };

/** How high a hood starts over a hob, the best first: level with the nearest wall cabinet beside it, or as high as a wall
 * cabinet hangs over this worktop (`usual`); never under the least for this kind of hob, which comes last. */
function heights(studioCtx: StudioContext, room: HoodRoom, hob: Hob, hood: HoodUnit, usual: number): number[] {
  const least = hob.at.y + leastHoodGap(studioCtx, hob.kind), start = Math.max(least, usual);
  const beside = wallUnits(room, hob, hood).filter(unit => unit.y < start + hood.state.h && unit.y + unit.state.h > start
    && Math.abs(alongFrom(hob, unit)) - (unit.state.w + hood.state.w) / 2 < BESIDE)
    .sort((a, b) => Math.abs(alongFrom(hob, a)) - Math.abs(alongFrom(hob, b)))[0];
  const ys = [Math.max(least, beside ? beside.y : usual), least].map(y => hungAt(studioCtx, hood.state, y));
  return ys.filter((y, i) => ys.findIndex(other => Math.abs(other - y) < EPS) === i);
}

/** Over the hob, its back on the worktop's back line, `off` to the right of the hob's middle. */
function poseOver(hob: Hob, hood: Pick<UnitPose, 'state'>, off: number, y: number): Pose {
  const { u, v } = unitAxes(hob.at.angle), out = hood.state.d / 2;
  return { x: hob.at.x + u.x * off + v.x * out, y, z: hob.at.z + u.z * off + v.z * out, angle: hob.at.angle };
}

export interface HoodPlace {
  readonly pose: Pose;
  /** How far its middle is from the hob's; 0: centred. */
  readonly off: number;
  /** What hangs where a centred one would. */
  readonly inWay: HoodUnit | null;
}

/** Where a new hood hangs over a hob: centred, else as little beside its middle as what is in the way leaves, its middle
 * still under the hood; no pose where nothing over the hob is free. */
export function placeOver(studioCtx: StudioContext, room: HoodRoom, hob: Hob, hood: HoodUnit, usual: number): HoodPlace | { readonly pose: null; readonly inWay: HoodUnit | null } {
  const ys = heights(studioCtx, room, hob, hood, usual), w = hood.state.w;
  const { cabinetHit } = createCabinetGeometry(studioCtx, () => room.units, () => studioObstacles(studioCtx, room.studio));
  const hit = cabinetHit({ ...hood, ...poseOver(hob, hood, 0, ys[0]!) }) as { readonly id?: unknown; readonly ownerId?: unknown; readonly units?: readonly unknown[] } | null;
  const ids = hit ? [hit.ownerId, hit.id, ...hit.units ?? []] : [], inWay = room.units.find(unit => ids.includes(unit.id)) ?? null;
  const beside = wallUnits(room, hob, hood).flatMap(unit => { const s = alongFrom(hob, unit), reach = (unit.state.w + w) / 2; return [s - reach, s + reach]; });
  for (const off of [0, ...beside.filter(s => Math.abs(s) > EPS && Math.abs(s) < w / 2 - EPS).sort((a, b) => Math.abs(a) - Math.abs(b))]) {
    for (const y of ys) {
      const pose = poseOver(hob, hood, off, y);
      if (hasRoomAt(studioCtx, room, { ...hood, ...pose })) return { pose, off, inWay: off ? inWay : null };
    }
  }
  return { pose: null, inWay };
}

/** How far a hood's middle may be off the hob's and still be over it, cm. */
export const OFF_CENTRE = 5;
/** How far beside the hob's middle a hood at `y` touches what hangs or stands next to it there, where centred it would leave
 * a strip too narrow for anything: the nearest first, none that would take it off what it touches on its other side. */
function closedUp(room: HoodRoom, hob: Hob, hood: HoodUnit, y: number): number[] {
  const { v } = unitAxes(hob.at.angle), { h, d } = hood.state, centred = poseOver(hob, hood, 0, y);
  const strips = room.units.filter(unit => unit.id !== hood.id && sameAngle(unit.angle, hob.at.angle) && unit.y < y + h - EPS && unit.y + unit.state.h > y + EPS
    && Math.abs((unit.x - centred.x) * v.x + (unit.z - centred.z) * v.z) < (unit.state.d + d) / 2 - EPS)
    .map(unit => { const s = alongFrom(hob, unit); return { side: Math.sign(s), wide: Math.abs(s) - (unit.state.w + hood.state.w) / 2 }; });
  const next = (side: number) => Math.min(...strips.filter(strip => strip.side === side).map(strip => strip.wide));
  return [-1, 1].filter(side => next(side) > .1 && next(side) <= OFF_CENTRE + EPS && next(-side) > .1).sort((a, b) => next(a) - next(b)).map(side => side * next(side));
}
/** Where a hood that is there already is centred over a hob: at its own height, or the least one for the hob where it hangs
 * lower; against the cabinet beside it where that is as good as the middle and leaves no strip between them. Null where
 * that is not free. */
export function centredOver(studioCtx: StudioContext, room: HoodRoom, hob: Hob, hood: HoodUnit): Pose | null {
  const own = hood.y, least = hob.at.y + leastHoodGap(studioCtx, hob.kind);
  return [Math.max(own, least), own].filter(y => y > hob.at.y).flatMap(y => [...closedUp(room, hob, hood, y), 0].map(off => poseOver(hob, hood, off, y)))
    .find(pose => hasRoomAt(studioCtx, room, { ...hood, ...pose })) ?? null;
}

/** How high a hood that hangs too low over its hob is raised: to the least for that kind of hob, or a little more to hang
 * level with the wall cabinets beside it; null where it has no room there, or a business hangs none that high. */
export function raisedOver(studioCtx: StudioContext, room: HoodRoom, hob: Hob, hood: HoodUnit): number | null {
  const least = hob.at.y + leastHoodGap(studioCtx, hob.kind);
  return heights(studioCtx, room, hob, hood, least).find(y => y >= least - EPS && y > hood.y + EPS && hasRoomAt(studioCtx, room, { ...hood, y })) ?? null;
}
