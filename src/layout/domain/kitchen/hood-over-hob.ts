import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { sectionOrigins } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { type HobKind, hasHob, hobKindOf, isHobFitting } from '../../../design/domain/kitchen/hob-kinds';
import { hobHoodGapKey } from '../../../furniture/domain/construction/kitchen-parameters';
import { type KitchenSpan, type Pose, type UnitPose, sameAngle } from '../../../furniture/domain/kitchen/kitchen-runs';
import { isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { footprintOn, worktopStand } from './on-worktop';

/**
 * Where a cooker hood hangs over a hob: what is over what, how far off its middle, how high over it. This is the one place
 * that says it; it is read by a new hood's place and its right height (hood-places.ts), what follows the hob after an edit
 * (layout/application/projects/hood-following.ts) and Design check (engine/rules/hood-over-hob.ts). Centimetres.
 */
export type HoodUnit = UnitPose & { readonly y: number; readonly state: UnitPose['state'] & EditorDesign };

/** A hob where it stands: a hob on a worktop, or one built into a cabinet. */
export interface Hob {
  /** The piece it is, or is in; `key` is its own, a cabinet may have a second one. */
  readonly unit: HoodUnit['id'];
  readonly key: string;
  readonly kind: HobKind;
  /** Behind its middle, on the back line of its worktop, at the worktop's top, facing as the worktop does: what a hood
   * hangs from and goes along with. */
  readonly at: Pose;
  /** How far it reaches along the worktop, and how far its middle is out from the back line. */
  readonly width: number;
  readonly out: number;
}

/** Every hob of a kitchen; `tops`: its worktops (on-worktop.ts worktopsOf). */
export function hobsOf(studioCtx: StudioContext, units: readonly HoodUnit[], tops: readonly KitchenSpan[]): Hob[] {
  return units.filter(unit => hasHob(unit.state)).flatMap(unit => isWorktopFixture(unit.state) ? [standing(tops, unit)] : builtIn(studioCtx, tops, unit));
}
const hobAt = (unit: HoodUnit, key: string, back: Omit<Pose, 'x' | 'z'>, middle: { readonly x: number; readonly z: number }, width: number, out: number): Hob => {
  const { v } = unitAxes(back.angle);
  return { unit: unit.id, key, kind: hobKindOf(unit.state).key, width, out, at: { ...back, x: middle.x - v.x * out, z: middle.z - v.z * out } };
};
/** A hob on a worktop; one an old project left off its worktop is read by its own back. */
export function standing(tops: readonly KitchenSpan[], unit: HoodUnit): Hob {
  const { top } = worktopStand(tops, unit), key = String(unit.id);
  if (!top) return hobAt(unit, key, { y: unit.y, angle: unit.angle }, unit, unit.state.w, unit.state.d / 2);
  const { s0, s1, t0, t1 } = footprintOn(top, unit);
  return hobAt(unit, key, { y: top.y + top.height, angle: top.angle }, unit, s1 - s0, (t0 + t1) / 2);
}
function builtIn(studioCtx: StudioContext, tops: readonly KitchenSpan[], unit: HoodUnit): Hob[] {
  const { state } = unit, top = tops.find(span => span.units.includes(unit.id)), lefts = sectionOrigins(studioCtx, state), { u } = unitAxes(unit.angle);
  const { computeLayout } = createWardrobeGeometry(studioCtx, () => ({ ...state, sel: 0, item: -1, divider: -1, space: null }));
  return state.secs.slice(0, state.n).flatMap((items, bay) => computeLayout(bay).flatMap((at, i) => {
    if (!isHobFitting(items[i]!.k)) return [];
    const s = lefts[bay]! + (at.x0 + at.x1) / 2 - state.w / 2, y = top ? top.y + top.height : unit.y + state.h;
    return [hobAt(unit, `${unit.id}/${bay}/${i}`, { y, angle: unit.angle }, { x: unit.x + u.x * s, z: unit.z + u.z * s }, at.w, state.d / 2)];
  }));
}

/** How a hood hangs over a hob: how far its middle is to the right of the hob's (negative: to its left), and how far its
 * underside is over the worktop. */
export interface OverHob { readonly hob: Hob; readonly off: number; readonly gap: number }
const EPS = .01;

/** How far a piece is along the wall from a hob, and its back from the hob's back line. */
function fromHob({ at }: Hob, piece: UnitPose) {
  const { u, v } = unitAxes(at.angle), dx = piece.x - at.x, dz = piece.z - at.z;
  return { off: dx * u.x + dz * u.z, back: dx * v.x + dz * v.z - piece.state.d / 2 };
}

/** The hob a hood hangs over: the one whose middle is under it, along the wall, with the hood reaching out over it; none
 * where there is no such hob. Of two, the nearer to its middle. */
export function hobUnder(hobs: readonly Hob[], hood: UnitPose): OverHob | null {
  const over = hobs.flatMap(hob => {
    const { off, back } = fromHob(hob, hood), gap = (hood.y ?? 0) - hob.at.y;
    // Its back near the worktop's back line: a hood on the other side of the wall, or across the room, is over nothing.
    const reaches = back < hob.out && back + hood.state.d > hob.out / 2;
    return sameAngle(hood.angle, hob.at.angle) && Math.abs(off) < hood.state.w / 2 - EPS && reaches && gap > 0 ? [{ hob, off, gap }] : [];
  });
  return over.sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0] ?? null;
}

/** The least height of a hood over a hob of this kind (cm over the worktop): the business's, else the kind's own. */
export const leastHoodGap = (studioCtx: StudioContext, kind: HobKind): number =>
  (studioCtx.stamp.parameters.get(hobHoodGapKey(kind)).defaultFor('kitchen') ?? hobKindOf({ hobKind: kind }).hood * 10) / 10;

/** Where a piece that goes along with another is when that one has gone from `from` to `to`: the same way along it, the same
 * way out from it and the same height over it, turned as it is turned. */
export function goneAlong(piece: Pose, from: Pose, to: Pose): Pose {
  const was = unitAxes(from.angle), is = unitAxes(to.angle), dx = piece.x - from.x, dz = piece.z - from.z;
  const s = dx * was.u.x + dz * was.u.z, t = dx * was.v.x + dz * was.v.z;
  return { x: to.x + is.u.x * s + is.v.x * t, y: piece.y + to.y - from.y, z: to.z + is.u.z * s + is.v.z * t, angle: (((piece.angle + to.angle - from.angle) % 360) + 360) % 360 };
}
