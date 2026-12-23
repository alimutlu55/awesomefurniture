import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { holdsHood } from '../../../design/domain/kitchen/hob-kinds';
import { goneAlong, hobUnder, hobsOf, type HoodUnit, standing } from './hood-over-hob';
import { hasRoomAt, type HoodRoom } from './hood-places';
import type { KitchenSpan, Pose, UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { installationKind, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { footprintOn, placeOnTop, turnOn, unitUnder, worktopStand } from './on-worktop';
import { clearOfSink, suitsHob } from './worktop-places';
import { BESIDE_HOB, worktopBeside } from './worktop-room';

/**
 * A hob with too little worktop beside it, moved along its own worktop: over the nearest cabinet that suits it with
 * `BESIDE_HOB` on both sides, as near that cabinet's middle as leaves it. It comes no nearer to a sink than it should, or
 * than it is, somebody can stand in front of it there, and its hood has room over it. Centimetres.
 */
export interface HobAlong {
  readonly hob: Pose;
  /** Its hood, gone along with it. */
  readonly hood?: { readonly id: UnitPose['id']; readonly pose: Pose };
}

const EPS = .01;
/** A piece on the floor this near in front of the worktop leaves nobody room to cook there. */
const STANDS = 40;

export function hobPlacesAlong(studioCtx: StudioContext, room: HoodRoom, tops: readonly KitchenSpan[], hob: HoodUnit): HobAlong[] {
  const { units } = room, { top } = worktopStand(tops, hob);
  if (!top) return [];
  const now = footprintOn(top, hob), width = now.s1 - now.s0, t = (now.t0 + now.t1) / 2, turn = turnOn(tops, hob), others = units.filter(unit => unit.id !== hob.id);
  const boxes = others.map(unit => ({ unit, box: footprintOn(top, unit) }));
  const sinks = boxes.filter(({ unit, box }) => kitchenUnit(unit.state.unit).fixture === 'sink' && box.t1 > 0 && box.t0 < top.depth).map(({ box }) => box);
  const inFront = boxes.filter(({ unit, box }) => unit.y < top.y && box.t1 > top.depth + EPS && box.t0 < top.depth + STANDS).map(({ box }) => box);
  const cabinets = boxes.filter(({ unit }) => top.units.includes(unit.id) && !installationKind(unit.state)), unsuited = cabinets.filter(({ unit }) => !suitsHob(studioCtx, unit.state)).map(({ box }) => box);
  /** No narrower than the hob, or than the cabinet it is over now. */
  const least = Math.min(width, unitUnder(tops, units, hob)?.state.w ?? width);
  const meets = (a: typeof now, b: typeof now) => Math.min(a.s1, b.s1) - Math.max(a.s0, b.s0) > EPS;
  const away = (a: typeof now, b: typeof now) => Math.max(a.s0 - b.s1, b.s0 - a.s1);
  const { hood, over } = hoodOf(studioCtx, units, tops, hob);

  const at = (s: number): HoodUnit | null => { const place = placeOnTop(top, hob, turn, s, t, others); return place && { ...hob, x: place.x, y: place.y, z: place.z, angle: place.angle }; };
  const places = cabinets.filter(({ box }) => box.s1 - box.s0 >= least - EPS).flatMap(({ box }): (HobAlong & { readonly by: number })[] => {
    const middle = (box.s0 + box.s1) / 2, play = Math.max(0, (box.s1 - box.s0 - width) / 2), first = at(middle), beside = first && worktopBeside(tops, units, first);
    if (!first || !beside) return [];
    const shift = Math.max(0, BESIDE_HOB - beside.left.has) - Math.max(0, BESIDE_HOB - beside.right.has), moved = shift ? at(middle + shift) : first;
    if (!moved || Math.abs(shift) > play + EPS) return [];
    const { left, right } = worktopBeside(tops, units, moved)!, to = footprintOn(top, moved);
    if (Math.min(left.has, right.has) < BESIDE_HOB - EPS || [...unsuited, ...inFront].some(b => meets(to, b)) || !sinks.every(sink => clearOfSink(away(to, sink), away(now, sink)))) return [];
    const { x, y, z, angle } = moved, by = Math.abs(to.s0 - now.s0), found = { hob: { x, y, z, angle }, by };
    if (!hood || !over) return [found];
    const pose = goneAlong({ x: hood.x, y: hood.y, z: hood.z, angle: hood.angle }, over.at, standing(tops, moved).at);
    return hasRoomAt(studioCtx, { ...room, units: units.map(unit => unit.id === hob.id ? moved : unit) }, { ...hood, ...pose }) ? [{ ...found, hood: { id: hood.id, pose } }] : [];
  });
  return places.sort((a, b) => a.by - b.by).map(({ by: _by, ...place }) => place);
}

/** The hood that hangs over a hob, and that hob as the hood reads it. */
function hoodOf(studioCtx: StudioContext, units: readonly HoodUnit[], tops: readonly KitchenSpan[], hob: HoodUnit) {
  const hoods = units.filter(unit => holdsHood(unit.state)), hobs = hoods.length ? hobsOf(studioCtx, units, tops) : [];
  const hood = hoods.find(unit => hobUnder(hobs, unit)?.hob.key === String(hob.id));
  return { hood, over: hood && hobUnder(hobs, hood)!.hob };
}
