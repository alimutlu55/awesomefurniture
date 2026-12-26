import { roomHeight, type Studio, type StudioCeiling } from '../../design/domain/studio/studio';
import { ceilingLowerProfile, sectionLowerProfile } from './surface-boundary';
import { ceilingFrame } from './studio-ceiling';

/**
 * What comes down from a ceiling, as flat undersides: the one place that turns its shape (a slope, a staircase, a beam, a
 * boxing, a pillar) into planes, which are what of it is hard (room-fabric.ts).
 */
export interface FloorPoint { readonly x: number; readonly z: number }
/** One flat underside: the convex part of the floor it is over, its height over each corner of that, and the height the solid
 * over it ends at. Centimetres. */
export interface CeilingPlane {
  readonly footprint: readonly FloorPoint[];
  readonly heights: readonly number[];
  /** Infinity where it goes on up into the building; a boxing's own top where that is lower than the room. */
  readonly top: number;
}

/** An underside this low stands on the floor: a pillar's, a boxed-in wall's. Centimetres. */
export const GROUNDED = 1;
const EPS = 1e-8;

/** Clips a convex floor shape to a half-plane, keeping points with a nonnegative distance. */
export function clipFloor(points: readonly FloorPoint[], distance: (p: FloorPoint) => number): FloorPoint[] {
  const out: FloorPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!, da = distance(a), db = distance(b);
    if (da >= -EPS) out.push(a);
    if ((da < -EPS) !== (db < -EPS)) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return out;
}
export function hasArea(points: readonly FloorPoint[]): boolean {
  const area = points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length]!;
    return sum + a.x * b.z - b.x * a.z;
  }, 0);
  return Math.abs(area) > EPS;
}

/** Where a shape's solid ends upwards. */
function topOf(studio: Studio, c: StudioCeiling): number {
  const highest = [c.outline, c.section].flatMap(side => side?.length ? [Math.max(...side.map(p => p.y))] : []);
  const top = Math.min(Infinity, ...highest) + Math.max(0, c.edgeRise ?? 0);
  return top < roomHeight(studio) - .01 ? top : Infinity;
}

/** Each stretch of the underside of a shape that comes down from the ceiling, or stands on the floor under it. */
export function ceilingPlanes(studio: Studio, ceiling: StudioCeiling): CeilingPlane[] {
  const frame = ceilingFrame(studio, ceiling), planes: CeilingPlane[] = [];
  if (!frame) return planes;
  const along = (p: FloorPoint) => frame.local(p).s, across = (p: FloorPoint) => frame.local(p).d;
  const at = ceiling.run === 'along' ? along : across, other = ceiling.run === 'along' ? across : along;
  const own = ceiling.run === 'along' ? frame.across : frame.along, top = topOf(studio, ceiling);
  /** The floor between two places along the shape's run and two across it. */
  const patch = (t0: number, t1: number, o0: number, o1: number) => ceiling.run === 'along'
    ? [frame.at(t0, o0), frame.at(t1, o0), frame.at(t1, o1), frame.at(t0, o1)] : [frame.at(o0, t0), frame.at(o1, t0), frame.at(o1, t1), frame.at(o0, t1)];
  /** Each stretch of an underside, as a plane over its strip of the floor. */
  const pieces = (list: readonly { t: number; y: number }[], coord: (p: FloorPoint) => number) => list.slice(1).flatMap((b, i) => {
    const a = list[i]!;
    return b.t - a.t <= EPS ? [] : [{ from: a.t, to: b.t, y: (p: FloorPoint) => a.y + (b.y - a.y) * (coord(p) - a.t) / (b.t - a.t) }];
  });
  const lift = (p: FloorPoint) => ceiling.run === 'along' ? (ceiling.edgeRise ?? 0) * across(p) / ceiling.depth : 0;
  const add = (footprint: readonly FloorPoint[], y: (p: FloorPoint) => number) => {
    if (hasArea(footprint)) planes.push({ footprint, heights: footprint.map(p => y(p) + lift(p)), top });
  };
  const section = sectionLowerProfile(ceiling), sides = section ? pieces(section, other) : [null];
  for (const front of pieces(ceilingLowerProfile(ceiling), at)) for (const side of sides) {
    const from = Math.max(own.from, side?.from ?? -Infinity), to = Math.min(own.to, side?.to ?? Infinity);
    if (to - from <= EPS) continue;
    const over = patch(front.from, front.to, from, to);
    if (!side) { add(over, front.y); continue; }
    // Seen from both sides, the underside is the higher of the two: split where they cross so each part is a plane.
    for (const [high, low] of [[front, side], [side, front]] as const) add(clipFloor(over, p => high.y(p) - low.y(p)), high.y);
  }
  return planes;
}
