/**
 * Measure: the clear room around a point on a surface. From just off the surface, the room is read along the surface's
 * two directions, each both ways, to whatever stands there next: the boards of a compartment, a neighbour and a wall, the
 * ends of a wall. A direction with nothing on one side is open and gives no measure. Pure: `reach` is how the scene is
 * asked (the 3D view casts a ray; a test gives a box).
 */
export interface Point3 { readonly x: number; readonly y: number; readonly z: number }
export interface SpaceMeasure { readonly from: Point3; readonly to: Point3; /** Centimetres, to the millimetre. */ readonly length: number }

/** How far off the tapped surface the room is read (cm): clear of the surface itself, inside the space in front of it. */
export const MEASURE_OFF = 1;
/** The farthest a measure reads (cm). */
export const MEASURE_REACH = 2000;

const add = (p: Point3, d: Point3, t: number): Point3 => ({ x: p.x + d.x * t, y: p.y + d.y * t, z: p.z + d.z * t });
const cross = (a: Point3, b: Point3): Point3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (p: Point3): Point3 => { const l = Math.hypot(p.x, p.y, p.z) || 1; return { x: p.x / l, y: p.y / l, z: p.z / l }; };

/** The two directions a surface is measured along: across and up for one that stands (a wall, a back panel, a door);
 * the room's two floor directions for one that lies (a floor, a shelf, a worktop). */
export function measureAxes(normal: Point3): readonly [Point3, Point3] {
  if (Math.abs(normal.y) > .9) return [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }];
  const up = { x: 0, y: 1, z: 0 };
  return [unit(cross(up, normal)), up];
}

/** The clear room around `point` on a surface facing `normal`: one measure for each direction closed on both sides. */
export function measureSpace(point: Point3, normal: Point3, reach: (origin: Point3, direction: Point3) => number | null): SpaceMeasure[] {
  const origin = add(point, unit(normal), MEASURE_OFF), out: SpaceMeasure[] = [];
  for (const axis of measureAxes(normal)) {
    const back = { x: -axis.x, y: -axis.y, z: -axis.z }, ahead = reach(origin, axis), behind = reach(origin, back);
    if (ahead === null || behind === null) continue;
    const length = Math.round((ahead + behind) * 10) / 10;
    if (length >= .5) out.push({ from: add(origin, back, behind), to: add(origin, axis, ahead), length });
  }
  return out;
}

/** Shorter than this between its two points (cm) a drag is a tap: no measure is kept for it. */
export const MEASURE_LEAST = .5;

/** A measure between two points a person chose, as a tape held between them: its length to the millimetre. */
export function pointMeasure(from: Point3, to: Point3): SpaceMeasure {
  return { from, to, length: Math.round(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * 10) / 10 };
}

/**
 * The end of a measure made straight where it nearly is: an end within `near` of level with its start, or of plumb, or of
 * square to it, takes the start's own height or place, so a width is measured level and a height plumb. `near` says whether
 * moving the end to a candidate is small enough to take (the view judges it in pixels; a test in centimetres).
 */
export function straightened(from: Point3, to: Point3, near: (candidate: Point3, end: Point3) => boolean): Point3 {
  let end = to;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (end[axis] === from[axis]) continue;
    const candidate = { ...end, [axis]: from[axis] };
    // Never onto the start itself: a measure keeps its length.
    if ((candidate.x !== from.x || candidate.y !== from.y || candidate.z !== from.z) && near(candidate, end)) end = candidate;
  }
  return end;
}
