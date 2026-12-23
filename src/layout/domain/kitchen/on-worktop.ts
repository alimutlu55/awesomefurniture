import { unitAxes } from '../../../basics/domain/geometry/turned';
import { automaticInstallationParts } from './automatic-installation';
import type { PanelPose } from './end-panels';
import { type KitchenSpan, type Pose, type UnitPose, kitchenSpans } from '../../../furniture/domain/kitchen/kitchen-runs';
import { isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * A sink or a hob is let into a cut-out in the worktop, so it needs worktop under it and board all round it. This is the
 * one place that says whether it has that, by how much it has not, and the nearest place where it does. Everything that
 * puts a sink or hob somewhere, moves it, settles it after an edit or checks it reads this file: adding and duplicating
 * (commands/worktop-commands.ts), dragging (pieces/cabinet-piece.ts), after an edit (projects/worktop-settling.ts), a
 * design spec (spec/build-spec-worktop.ts) and Design check (engine/rules/on-worktop.ts). Centimetres.
 *
 * Two worktops that meet at a corner are two worktops, as kitchenSpans cuts them: nothing is let in across their joint.
 */

/** The least board left between a sink's or hob's rim and the worktop's edge, or another one's rim. The cut-out itself lies
 * a little inside the rim, so there is more board round the hole. To confirm with a workshop. */
const LAND = 3;
/** Within this a length is as asked: a saved place is rounded. */
const EPS = .01;
/** Within this it stands on the worktop's top. */
const LEVEL = .5;

/** A piece of a kitchen with its whole design: a cabinet under a worktop, or a sink or hob on one. */
export type WorktopUnit = UnitPose & { readonly state: UnitPose['state'] & EditorDesign };

export type WorktopEdge = 'left' | 'right' | 'back' | 'front';
const EDGES: readonly WorktopEdge[] = ['left', 'right', 'back', 'front'];

/** Where a sink or hob stands: the worktop under it (none: null), the board it has on each side up to that worktop's edge
 * (negative: how far it hangs past), and how far it is over that worktop's top (negative: sunk in it). */
export interface WorktopStand {
  readonly top: KitchenSpan | null;
  readonly board: Readonly<Record<WorktopEdge, number>>;
  readonly lift: number;
}

/** A place on a worktop with board all round, and how far (seen from above) it is from the place asked for: in all, and
 * along the worktop to its right (negative: to its left). */
export interface WorktopPlace extends Pose { readonly top: KitchenSpan; readonly off: number; readonly shift: number }

/** The worktops over these units as they are cut, the end panels that carry them included. `placed`: the units as the
 * drawings and the engine place them, which hold those panels already. */
export function worktopsOf(studioCtx: StudioContext, units: readonly UnitPose[], placed = false): KitchenSpan[] {
  const panels = placed ? [] : automaticInstallationParts(studioCtx, units as readonly PanelPose[]);
  return kitchenSpans(studioCtx, [...units, ...panels]).filter(s => s.kind === 'worktop');
}

const surface = (top: KitchenSpan) => top.y + top.height;
const turned = (angle: number) => ((angle % 360) + 360) % 360;

/** How far a piece reaches along a worktop and across it, turned `turn` from the way the worktop faces. */
function reach({ w, d }: { readonly w: number; readonly d: number }, turn: number) {
  const a = turn * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return { along: w * c + d * s, across: w * s + d * c };
}
/** A rectangle on the floor plan that a place is measured on. */
type Ground = Pick<KitchenSpan, 'x' | 'z' | 'angle' | 'length' | 'depth'>;
/** Where a point is on a worktop, from its left end and from its back. */
function onTop(top: Ground, p: { readonly x: number; readonly z: number }) {
  const { u, v } = unitAxes(top.angle), dx = p.x - top.x, dz = p.z - top.z;
  return { s: dx * u.x + dz * u.z + top.length / 2, t: dx * v.x + dz * v.z + top.depth / 2 };
}
/** The stretch of a worktop a piece stands over, seen from above. */
export function footprintOn(top: Ground, p: UnitPose) {
  const { s, t } = onTop(top, p), { along, across } = reach(p.state, p.angle - top.angle);
  return { s0: s - along / 2, s1: s + along / 2, t0: t - across / 2, t1: t + across / 2 };
}

function boardOn(top: KitchenSpan, fixture: UnitPose): WorktopStand['board'] {
  const { s0, s1, t0, t1 } = footprintOn(top, fixture);
  return { left: s0, right: top.length - s1, back: t0, front: top.depth - t1 };
}

/** How a sink or hob stands: on the worktop under its middle, else the one its edge still reaches over. */
export function worktopStand(tops: readonly KitchenSpan[], fixture: UnitPose): WorktopStand {
  const over = tops.map(top => {
    const board = boardOn(top, fixture), { s, t } = onTop(top, fixture), reaches = footprintOn(top, fixture);
    return { top, board, lift: (fixture.y ?? 0) - surface(top), under: s >= -EPS && s <= top.length + EPS && t >= -EPS && t <= top.depth + EPS,
      touches: reaches.s1 > EPS && reaches.s0 < top.length - EPS && reaches.t1 > EPS && reaches.t0 < top.depth - EPS };
  }).filter(o => o.under || o.touches);
  const least = (o: { readonly board: WorktopStand['board'] }) => Math.min(...EDGES.map(edge => o.board[edge]));
  over.sort((a, b) => Number(b.under) - Number(a.under) || Math.abs(a.lift) - Math.abs(b.lift) || least(b) - least(a));
  const { top, board, lift } = over[0] ?? { top: null, board: { left: 0, right: 0, back: 0, front: 0 }, lift: 0 };
  return { top, board, lift };
}

/** Whether it stands on a worktop at all, its whole rim on it: without that there is nothing to cut it into. */
export const onWorktop = ({ top, board, lift }: WorktopStand) => !!top && Math.abs(lift) < LEVEL && EDGES.every(edge => board[edge] >= -EPS);
/** Whether it also has the least board all round, so the cut-out leaves a worktop that holds. */
export const hasBoardRound = (stand: WorktopStand) => onWorktop(stand) && !shortEdges(stand).length;
/** The edges where the board beside it is less than the least. */
export const shortEdges = ({ board }: WorktopStand): WorktopEdge[] => EDGES.filter(edge => board[edge] < LAND - EPS);
export const leastBoard = () => LAND;

/** The stretches along a worktop where the middle of a piece may be, clear of what else stands on it or through it: other
 * sinks and hobs with the least board between, a tall cabinet, a wall cabinet that comes down to it. */
function freeStretches(top: KitchenSpan, fixture: UnitPose, turn: number, t: number, others: readonly UnitPose[]): [number, number][] {
  const { along, across } = reach(fixture.state, turn), low = surface(top) + .05, high = surface(top) + fixture.state.h;
  let free: [number, number][] = [[LAND + along / 2, top.length - LAND - along / 2]];
  for (const other of others) {
    if (other.id === fixture.id || (other.y ?? 0) >= high || (other.y ?? 0) + other.state.h <= low) continue;
    const gap = isWorktopFixture(other.state) ? LAND : 0, box = footprintOn(top, other);
    if (box.t1 + gap <= t - across / 2 + EPS || box.t0 - gap >= t + across / 2 - EPS) continue;
    const from = box.s0 - gap - along / 2, to = box.s1 + gap + along / 2;
    free = free.flatMap(([a, b]): [number, number][] => to <= a + EPS || from >= b - EPS ? [[a, b]] : [[a, from], [to, b]]);
  }
  return free.filter(([a, b]) => b >= a - EPS);
}

/** The place on one worktop nearest to `s` along it and `t` across it (left out: the middle of its depth), facing `turn`
 * from the way the worktop does; null where it has no room for it. */
export function placeOnTop(top: KitchenSpan, fixture: UnitPose, turn: number, s: number, t: number | undefined, others: readonly UnitPose[]): WorktopPlace | null {
  const { across } = reach(fixture.state, turn), t0 = LAND + across / 2, t1 = top.depth - t0;
  if (t1 < t0 - EPS) return null;
  const mid = top.depth / 2, at = t1 < t0 ? mid : Math.min(t1, Math.max(t0, t ?? mid));
  const spots = freeStretches(top, fixture, turn, at, others).map(([a, b]) => Math.min(Math.max(a, b), Math.max(a, s)));
  if (!spots.length) return null;
  const best = spots.reduce((a, b) => Math.abs(b - s) < Math.abs(a - s) - EPS ? b : a);
  const { u, v } = unitAxes(top.angle), dx = best - top.length / 2, dz = at - top.depth / 2;
  const x = top.x + u.x * dx + v.x * dz, z = top.z + u.z * dx + v.z * dz;
  return { x, y: surface(top), z, angle: turned(top.angle + turn), top, off: Math.hypot(x - fixture.x, z - fixture.z), shift: best - onTop(top, fixture).s };
}

/** The place nearest to where a sink or hob is aimed that has board all round it, on any of the worktops; null where none
 * has room. `turn`: how it faces from the way its worktop does (0: the same way); where it does not fit turned like that, it
 * faces the nearer of the two ways along the worktop. `middle`: in the middle of the worktop's depth, whatever was aimed at. */
export function nearestPlace(tops: readonly KitchenSpan[], fixture: UnitPose, others: readonly UnitPose[], { turn = 0, middle = false }: { readonly turn?: number; readonly middle?: boolean } = {}): WorktopPlace | null {
  const along = turned(turn) > 90 && turned(turn) <= 270 ? 180 : 0;
  const places = tops.flatMap(top => {
    const { s, t: aimed } = onTop(top, fixture), t = middle ? undefined : aimed;
    return placeOnTop(top, fixture, turn, s, t, others) ?? placeOnTop(top, fixture, along, s, t, others) ?? [];
  });
  return places.reduce<WorktopPlace | null>((best, place) => best && best.off <= place.off + EPS ? best : place, null);
}

/** How a sink or hob faces from the way the worktop under it does; the same way where it is on none. */
export const turnOn = (tops: readonly KitchenSpan[], fixture: UnitPose): number => {
  const { top } = worktopStand(tops, fixture);
  return top ? turned(fixture.angle - top.angle) : 0;
};

/** The unit a sink or hob stands over: the one under its middle, whose cut-out it is and which takes it along. */
export function unitUnder(tops: readonly KitchenSpan[], units: readonly UnitPose[], fixture: UnitPose): UnitPose | undefined {
  const { top } = worktopStand(tops, fixture);
  if (!top) return undefined;
  const { s } = onTop(top, fixture);
  const gap = (unit: UnitPose) => { const { s0, s1 } = footprintOn(top, unit); return Math.max(0, s0 - s, s - s1); };
  return units.filter(unit => top.units.includes(unit.id)).sort((a, b) => gap(a) - gap(b))[0];
}
