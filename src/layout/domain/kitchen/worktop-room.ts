import type { KitchenSpan, UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { unitAxes } from '../../../furniture/domain/kitchen/kitchen-runs';
import { isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { footprintOn, worktopStand } from './on-worktop';

/**
 * The worktop one can put something down on: how much there is beside a hob, and how much within reach of an appliance hot
 * things come out of. What holds a sink or hob is on-worktop.ts; this reads the same worktops for the room left on them.
 * Read by the planning rules (practice/work-room.ts) and by where a hob goes (worktop-places.ts, hob-along.ts). Centimetres.
 */

/** Worktop on each side of a hob: a pan is set down there and its handle turned over it. NKBA's planning guidelines ask for
 * 30.5 on one side and 38 on the other; to confirm with a workshop. */
export const BESIDE_HOB = 30;

/** What hangs lower than this over a worktop takes the place under it: nothing is put down there. To confirm. */
const CLEAR_OVER = 35;
/** What stands this much higher than the worktop is a side the heat and the grease of a hob go up against. */
const TALL_OVER = 30;
/** Two worktops this near one another, and this near in height, are one to put something on: the strip at a corner between. */
const JOINT = 5;
const LEVEL = 1;
/** Within this along the wall a worktop is beside a piece: a panel or a filler strip between. */
const BESIDE = 10;
/** Across from an appliance a worktop is within reach up to here (NKBA: 122). */
const ACROSS = 120;
/** Less than this of a depth in common is only a corner that touches. */
const SHARES = 10;
const EPS = .01;

const surface = (top: KitchenSpan) => top.y + top.height;
/** A worktop as a piece, to be measured on another. */
const slab = ({ x, z, angle, length, depth, height, y }: KitchenSpan): UnitPose => ({ id: '', x, y, z, angle, state: { w: length, h: height, d: depth } });

/** What takes a place on a worktop: a sink, a hob, a tall cabinet that stands at or through it, something hung down to it. */
const takesPlace = (top: KitchenSpan, unit: UnitPose) => (unit.y ?? 0) < surface(top) + CLEAR_OVER
  && (isWorktopFixture(unit.state) ? Math.abs((unit.y ?? 0) - surface(top)) < LEVEL : (unit.y ?? 0) + unit.state.h > surface(top) + LEVEL);

/** One side of a hob: the free worktop there, and what ends it where that is no more than `BESIDE_HOB` away. */
export interface HobSide { readonly has: number; readonly by?: UnitPose['id']; readonly tall?: true }
export interface HobSides { readonly left: HobSide; readonly right: HobSide }

/** The worktop left and right of a sink's or hob's rim, on round the corner where the next worktop goes on there; null for
 * one that stands on none. */
export function worktopBeside(tops: readonly KitchenSpan[], units: readonly UnitPose[], fixture: UnitPose): HobSides | null {
  const { top } = worktopStand(tops, fixture);
  if (!top) return null;
  const at = footprintOn(top, fixture), middle = (at.t0 + at.t1) / 2;
  const ground = tops.filter(one => Math.abs(surface(one) - surface(top)) < LEVEL).map(one => footprintOn(top, slab(one))).filter(b => b.t0 <= middle && b.t1 >= middle);
  const stands = units.filter(unit => unit.id !== fixture.id && takesPlace(top, unit)).map(unit => ({ unit, box: footprintOn(top, unit) }))
    .filter(({ box }) => Math.min(box.t1, at.t1) - Math.max(box.t0, at.t0) > EPS);
  /** To the right as it is, to the left mirrored. */
  const side = (way: 1 | -1): HobSide => {
    const along = (b: typeof at): readonly [number, number] => way > 0 ? [b.s0, b.s1] : [-b.s1, -b.s0], [, edge] = along(at);
    let end = edge;
    for (const [from, to] of ground.map(along).sort((a, b) => a[0] - b[0])) if (from <= end + JOINT && to > end) end = to;
    const next = stands.map(({ unit, box }) => ({ unit, from: along(box)[0], to: along(box)[1] })).filter(o => o.from + o.to > 2 * edge - (at.s1 - at.s0) && o.to > edge + EPS)
      .sort((a, b) => a.from - b.from)[0];
    const has = Math.max(0, Math.min(end, next?.from ?? Infinity) - edge), near = next && next.from - edge < BESIDE_HOB;
    return { has, ...(near ? { by: next.unit.id, ...(!isWorktopFixture(next.unit.state) && (next.unit.y ?? 0) + next.unit.state.h > surface(top) + TALL_OVER ? { tall: true as const } : {}) } : {}) };
  };
  return { left: side(-1), right: side(1) };
}

/** The free stretches of the worktops, each as a worktop of its own. */
export function freeWorktop(tops: readonly KitchenSpan[], units: readonly UnitPose[]): KitchenSpan[] {
  return tops.flatMap(top => {
    const taken = units.filter(unit => takesPlace(top, unit)).map(unit => footprintOn(top, unit)).filter(b => Math.min(b.t1, top.depth) - Math.max(b.t0, 0) > SHARES)
      .map(b => [b.s0, b.s1] as const).sort((a, b) => a[0] - b[0]);
    const free: [number, number][] = [];
    let at = 0;
    for (const [from, to] of taken) { if (from > at + EPS) free.push([at, Math.min(from, top.length)]); at = Math.max(at, to); }
    if (top.length > at + EPS) free.push([at, top.length]);
    const { u } = unitAxes(top.angle);
    return free.filter(([a, b]) => b > a + EPS).map(([a, b]) => { const s = (a + b - top.length) / 2; return { ...top, x: top.x + u.x * s, z: top.z + u.z * s, length: b - a }; });
  });
}

/** The longest free stretch of worktop (`free`, freeWorktop) within reach of someone who opens this piece: beside it, over or
 * under it, or right across from it; 0 where there is none. */
export function worktopInReach(free: readonly KitchenSpan[], piece: UnitPose): number {
  const face = { x: piece.x, z: piece.z, angle: piece.angle, length: piece.state.w, depth: piece.state.d };
  const reached = free.filter(one => {
    const { s0, s1, t0, t1 } = footprintOn(face, slab(one)), aside = Math.max(s0 - face.length, -s1);
    return Math.min(t1, face.depth) - Math.max(t0, 0) > SHARES ? aside <= BESIDE : aside < -EPS && t0 >= 0 && t0 - face.depth <= ACROSS;
  });
  return Math.max(0, ...reached.map(one => one.length));
}
