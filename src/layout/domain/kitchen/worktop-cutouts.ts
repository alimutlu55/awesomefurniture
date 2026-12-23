import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { worktopThickness } from '../../../catalogue/domain/materials/configured-materials';
import { WardrobePlanner } from '../../../furniture/domain/planner/wardrobe-planner.js';
import type { BoardRole } from '../../../furniture/domain/boards/cabinet-boards';
import { backFaceOf } from '../../../furniture/domain/wardrobe/back-values';
import { wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { sectionOrigins, sectionWidths } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { type KitchenSpan } from '../../../furniture/domain/kitchen/kitchen-runs';
import { installationKind, isWorktopFixture, type WorktopFixture, worktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { type WorktopEdge, type WorktopUnit, leastBoard, unitUnder, worktopStand } from './on-worktop';
import { worktopOverhangOf } from '../../../furniture/domain/kitchen/worktop-values';

/**
 * The hole a worktop has for each sink and hob let into it: its size, its place and its corners. This is the one place
 * that works it out, for a piece of its own on a worktop and for one built into a cabinet. The parts a run shares
 * (drawings/run-parts.ts), and through them the cutting list and the factory's files, the set-out drawing
 * (drawings/appliance-details.ts) and the 3D view (viewport/kitchen-run-renderer.ts) all take it from here.
 *
 * The figures are what makers usually ask for, so a worktop can be drawn, ordered and marked out. The sheet that comes with
 * the sink or hob that is bought always decides, and every list says so. Centimetres.
 */

/** What a sink and a hob ask of the worktop: how far the rim covers it beyond the hole at each end (`side`) and at the front
 * and back (`front`), the radius of the hole's corners, how deep the bowl or the hob's body hangs from the top of the
 * worktop, and how deep, front to back, one built into a cabinet is at the most. `bowl`: open, so one sees into its hole; what has none covers it.
 * `opens`: the boards under it that are cut open for it, by their role; it stands in no other part of a cabinet.
 *
 * Sink: Blanco's Lemis 45 S-IF, 86 × 50 cm, is let into 84 × 48 cm, R15 (https://www.hifkitchens.co.uk/product/blanco-454795-lemis-45-s-if-st-steel/);
 * the bowl's 18 cm is to confirm with a workshop. Hob: Bosch's PUE611BF1B, 59.2 × 52.2 cm and 5.1 cm deep, is let into
 * 56 × 49 cm (https://media3.bosch-home.com/Documents/specsheet/en-GB/PUE611BF1B.pdf); its corners, and the upper edge of an upright
 * cut away for its shallow body, are to confirm with a workshop. */
const LET_IN = {
  sink: { side: 1, front: 1, radius: 1.5, hangs: 18, deepest: 50, bowl: true, opens: ['top'] },
  hob: { side: 2, front: 1.5, radius: .5, hangs: 5, deepest: 52, bowl: false, opens: ['top', 'side', 'partition', 'end-panel'] },
} as const satisfies Record<WorktopFixture, { readonly side: number; readonly front: number; readonly radius: number; readonly hangs: number; readonly deepest: number; readonly bowl: boolean; readonly opens: readonly BoardRole[] }>;
/** Which of them a fitting built into a cabinet is. */
const letInKind = (key: string): WorktopFixture | undefined => Object.hasOwn(LET_IN, key) ? key as WorktopFixture : undefined;

/** How much less deep than its cabinet one built in is: board in front of it and behind it. */
const ROUND_BUILT_IN = 8;
/** The steel round a sink's bowl, and the strip behind the bowl that the tap stands on. To confirm with a workshop. */
const BOWL_RIM = 4, TAP_STRIP = 10;
/** Air between the bowl and the boards of the cabinet it hangs in. */
const BOWL_AIR = .5;
/** A turn this near a quarter turn is one (degrees). */
const STRAIGHT = .5;
/** What hangs turned over a cabinet is read in slices about this wide. */
const SLICE = 2;

interface Spot { readonly x: number; readonly z: number; readonly angle: number }
/** A rectangle in the axes of what it belongs to, from that one's middle: x to its right, z to its front. */
export interface OwnRect { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number }

/** A sink or hob let into a worktop: where its middle is, on the worktop's top, and the size of its rim. */
export interface LetIn extends Spot {
  readonly kind: WorktopFixture;
  /** The piece it is, or the cabinet it is built into and its place in that (the section, and the fitting in it). */
  readonly id: WorktopUnit['id'];
  readonly item?: { readonly i: number; readonly j: number };
  readonly y: number; readonly w: number; readonly d: number;
}
export interface WorktopCutout {
  readonly of: LetIn;
  readonly top: KitchenSpan;
  /** Its size along the worktop and across it; for one turned `turn` degrees from the worktop, along itself. */
  readonly length: number; readonly width: number; readonly turn: number;
  /** Its middle, from the worktop's left end (seen from the front) and from its back. */
  readonly along: number; readonly across: number;
  /** The worktop left between it and each edge. */
  readonly board: Readonly<Record<WorktopEdge, number>>;
  readonly radius: number;
  readonly hangs: number;
}

const centred = (w: number, d: number): OwnRect => ({ x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 });
const corners = ({ x0, x1, z0, z1 }: OwnRect) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
function toRoom(spot: Spot, p: { readonly x: number; readonly z: number }) {
  const { u, v } = unitAxes(spot.angle);
  return { x: spot.x + u.x * p.x + v.x * p.z, z: spot.z + u.z * p.x + v.z * p.z };
}
function toOwn(spot: Spot, p: { readonly x: number; readonly z: number }) {
  const { u, v } = unitAxes(spot.angle), dx = p.x - spot.x, dz = p.z - spot.z;
  return { x: dx * u.x + dz * u.z, z: dx * v.x + dz * v.z };
}
/** A rectangle's corners as another's axes read them. */
export const cornersIn = (from: Spot, rect: OwnRect, into: Spot) => corners(rect).map(p => toOwn(into, toRoom(from, p)));
const boundsOf = (points: readonly { readonly x: number; readonly z: number }[]): OwnRect => ({ x0: Math.min(...points.map(p => p.x)), x1: Math.max(...points.map(p => p.x)),
  z0: Math.min(...points.map(p => p.z)), z1: Math.max(...points.map(p => p.z)) });
const isStraight = (turn: number) => { const off = ((turn % 90) + 90) % 90; return off < STRAIGHT || off > 90 - STRAIGHT; };

/** What of `rect` lies inside `room`: cut off at its sides where the two stand straight to each other, else made smaller
 * round its owner's middle until its corners are in. Null where nothing is left. */
function inside(at: Spot, rect: OwnRect, roomAt: Spot, room: OwnRect): OwnRect | null {
  if (isStraight(roomAt.angle - at.angle)) {
    const b = boundsOf(cornersIn(roomAt, room, at));
    const cut = { x0: Math.max(rect.x0, b.x0), x1: Math.min(rect.x1, b.x1), z0: Math.max(rect.z0, b.z0), z1: Math.min(rect.z1, b.z1) };
    return cut.x1 > cut.x0 && cut.z1 > cut.z0 ? cut : null;
  }
  const middle = toOwn(roomAt, at);
  const share = (from: number, to: number, low: number, high: number) => to > high ? (high - from) / (to - from) : to < low ? (low - from) / (to - from) : 1;
  const by = Math.min(...cornersIn(at, rect, roomAt).flatMap(p => [share(middle.x, p.x, room.x0, room.x1), share(middle.z, p.z, room.z0, room.z1)]));
  return by > 0 ? { x0: rect.x0 * by, x1: rect.x1 * by, z0: rect.z0 * by, z1: rect.z1 * by } : null;
}

/** Where a worktop may have a hole: all of it but the least board along each edge (on-worktop.ts). */
const landOf = (top: KitchenSpan) => centred(top.length - 2 * leastBoard(), top.depth - 2 * leastBoard());

/** The sinks and hobs built into a cabinet: each as wide as its own room in its section, in the middle of the worktop's depth. */
export function builtInto(studioCtx: StudioContext, unit: WorktopUnit): LetIn[] {
  const widths = sectionWidths(studioCtx, unit.state), lefts = sectionOrigins(studioCtx, unit.state), y = (unit.y ?? 0) + unit.state.h + worktopThickness(studioCtx, unit.state);
  return unit.state.secs.slice(0, unit.state.n).flatMap((items, i) => {
    if (!items.some(item => letInKind(item.k))) return [];
    const places = WardrobePlanner.layoutSection(items, widths[i]!);
    return items.flatMap((item, j): LetIn[] => {
      const kind = letInKind(item.k), at = places[j]!;
      if (!kind) return [];
      const middle = { x: lefts[i]! + at.x0 + at.w / 2 - unit.state.w / 2, z: worktopOverhangOf(unit.state) / 2 };
      return [{ kind, id: unit.id, item: { i, j }, ...toRoom(unit, middle), y, angle: unit.angle, w: at.w, d: Math.min(unit.state.d - ROUND_BUILT_IN, LET_IN[kind].deepest) }];
    });
  });
}

/** Every sink and hob let into these worktops, with the worktop it is let into. */
function letInto(studioCtx: StudioContext, tops: readonly KitchenSpan[], units: readonly WorktopUnit[]): { readonly of: LetIn; readonly top: KitchenSpan }[] {
  return units.flatMap(unit => {
    const kind = worktopFixture(unit.state);
    if (kind) {
      const { top, lift } = worktopStand(tops, unit);
      return top && Math.abs(lift) < 1 ? [{ top, of: { kind, id: unit.id, x: unit.x, y: unit.y ?? 0, z: unit.z, angle: unit.angle, w: unit.state.w, d: unit.state.d } }] : [];
    }
    const top = tops.find(one => one.units.includes(unit.id));
    return top ? builtInto(studioCtx, unit).map(of => ({ of, top })) : [];
  });
}

/** The hole of one, in its own axes. */
function holeOf(of: LetIn, top: KitchenSpan): OwnRect | null {
  const { side, front } = LET_IN[of.kind];
  return inside(of, centred(of.w - 2 * side, of.d - 2 * front), top, landOf(top));
}

/** The holes in these worktops, one for each sink and hob let into them. A hole lies inside its rim, and never nearer to the
 * worktop's edge than the least board it needs there: one that stands too near an edge gets a smaller hole. */
export function worktopCutouts(studioCtx: StudioContext, tops: readonly KitchenSpan[], units: readonly WorktopUnit[]): WorktopCutout[] {
  return letInto(studioCtx, tops, units).flatMap(({ of, top }): WorktopCutout[] => {
    const { radius, hangs } = LET_IN[of.kind], hole = holeOf(of, top);
    if (!hole) return [];
    const box = boundsOf(cornersIn(of, hole, top)), straight = isStraight(of.angle - top.angle);
    const length = straight ? box.x1 - box.x0 : hole.x1 - hole.x0, width = straight ? box.z1 - box.z0 : hole.z1 - hole.z0;
    return [{ of, top, length, width, turn: straight ? 0 : (((of.angle - top.angle) % 180) + 180) % 180, radius: Math.min(radius, length / 2, width / 2), hangs,
      along: (box.x0 + box.x1 + top.length) / 2, across: (box.z0 + box.z1 + top.depth) / 2,
      board: { left: top.length / 2 + box.x0, right: top.length / 2 - box.x1, back: top.depth / 2 + box.z0, front: top.depth / 2 - box.z1 } }];
  });
}
/** A hole's corners on its worktop, from the worktop's middle: x to its right, z to its front. */
export function cutoutCorners({ along, across, length, width, turn, top }: WorktopCutout) {
  const middle = { x: along - top.length / 2, z: across - top.depth / 2, angle: turn };
  return corners(centred(length, width)).map(p => toRoom(middle, p));
}

/** Whether one sees into its hole: a sink's bowl hangs there, a hob lies over it. */
export const hasBowl = ({ kind }: LetIn) => LET_IN[kind].bowl;
/** How far the rim reaches along its worktop, from the worktop's left end. */
export function rimAlong({ of, top }: WorktopCutout): readonly [number, number] {
  const { x0, x1 } = boundsOf(cornersIn(of, centred(of.w, of.d), top));
  return [x0 + top.length / 2, x1 + top.length / 2];
}

/** A sink's bowl in its rim, in the sink's own axes: in front of the strip its tap stands on. */
export const sinkBowl = (rim: { readonly w: number; readonly d: number }): OwnRect => ({ ...centred(rim.w - 2 * BOWL_RIM, rim.d - 2 * BOWL_RIM), z0: TAP_STRIP - rim.d / 2 });
export const BOWL_DEPTH = LET_IN.sink.hangs;
/** The widest sink whose bowl hangs between the sides of a cabinet it stands over the middle of. */
export const widestSinkOver = (studioCtx: StudioContext, state: WorktopUnit['state']) => state.w - 2 * (wardrobePanelThickness(studioCtx, state) + BOWL_AIR) + 2 * BOWL_RIM;
/** The boards of a cabinet that are cut open for what is let into the worktop over it, by their role. */
export const openedFor = ({ kind }: LetIn): readonly BoardRole[] => LET_IN[kind].opens;

/** What hangs in the hole, in its own axes: a sink's bowl, a hob's body as wide as its hole. */
const bodyOf = ({ of, top }: WorktopCutout): OwnRect | null => hasBowl(of) ? inside(of, sinkBowl(of), top, landOf(top)) : holeOf(of, top);

/** What a line across a shape's x at `x` cuts of it: from where to where in z. */
function across(points: readonly { readonly x: number; readonly z: number }[], x: number) {
  const met = points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length]!;
    return x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x) ? [] : a.x === b.x ? [a.z, b.z] : [a.z + (b.z - a.z) * (x - a.x) / (b.x - a.x)];
  });
  return { z0: Math.min(...met), z1: Math.max(...met) };
}
/** What hangs in the hole, as something that stands at `spot` reads it from its middle: one box where the two stand straight
 * to each other, else slices of it, each inside it, so together never more than the room it takes. */
export function bodySeenFrom(spot: Spot, cut: WorktopCutout): OwnRect[] {
  const body = bodyOf(cut);
  if (!body) return [];
  const points = cornersIn(cut.of, body, spot), box = boundsOf(points);
  if (isStraight(spot.angle - cut.of.angle)) return [box];
  const count = Math.ceil((box.x1 - box.x0) / SLICE), at = (i: number) => i === count ? box.x1 : box.x0 + (box.x1 - box.x0) * i / count;
  return Array.from({ length: count }, (_, i): OwnRect => {
    const left = across(points, at(i)), right = across(points, at(i + 1));
    return { x0: at(i), x1: at(i + 1), z0: Math.max(left.z0, right.z0), z1: Math.min(left.z1, right.z1) };
  }).filter(slice => slice.z1 > slice.z0);
}

/** The cabinet a sink's bowl hangs in, and the bowl, in the sink's own axes: inside that cabinet's sides, back and front,
 * however the sink stands over it. */
export function bowlUnder(studioCtx: StudioContext, tops: readonly KitchenSpan[], units: readonly WorktopUnit[], cut: WorktopCutout): { readonly cabinet: WorktopUnit; readonly bowl: OwnRect } | null {
  const own = units.find(unit => unit.id === cut.of.id)!, cabinets = units.filter(unit => !isWorktopFixture(unit.state) && !installationKind(unit.state));
  const cabinet = (cut.of.item ? own : unitUnder(tops, cabinets, own)) as WorktopUnit | undefined;
  if (!cabinet) return null;
  const { w, d } = cabinet.state, side = wardrobePanelThickness(studioCtx, cabinet.state) + BOWL_AIR;
  const boards = { x0: side - w / 2, x1: w / 2 - side, z0: backFaceOf(studioCtx, cabinet.state) + BOWL_AIR - d / 2, z1: d / 2 - BOWL_AIR };
  const free = bodyOf(cut), bowl = free && inside(cut.of, free, cabinet, boards);
  return bowl && { cabinet, bowl };
}
