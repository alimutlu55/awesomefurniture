/**
 * Measure: a tape held between two points a person chose in the room. Pure: the length between the points, an end made
 * level or plumb where it nearly is, and the ruler's marks along the tape. The 3D view finds the points (scene-picking.js)
 * and draws the tape (measure-marks.ts).
 */
export interface Point3 { readonly x: number; readonly y: number; readonly z: number }
export interface SpaceMeasure { readonly from: Point3; readonly to: Point3; /** Centimetres, to the millimetre. */ readonly length: number }

/** Shorter than this between its two points (cm) a drag went nowhere: no measure is kept for it. */
export const MEASURE_LEAST = .5;
/** How far off a surface or an edge a point may be and still be on it (cm). */
export const MEASURE_ON = .05;

const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z;

/** A measure between two points, as a tape held between them: its length to the millimetre. */
export function pointMeasure(from: Point3, to: Point3): SpaceMeasure {
  return { from, to, length: Math.round(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * 10) / 10 };
}

/** How far a point is off the flat surface through `on` that faces `normal` (cm). */
export const offSurface = (point: Point3, on: Point3, normal: Point3) => Math.abs(dot(sub(point, on), normal)) / (Math.hypot(normal.x, normal.y, normal.z) || 1);

/** How far a point is off the edge that runs from `a` to `b` (cm). */
export function offEdge(point: Point3, a: Point3, b: Point3): number {
  const along = sub(b, a), length = dot(along, along), t = length ? Math.max(0, Math.min(1, dot(sub(point, a), along) / length)) : 0;
  return Math.hypot(point.x - a.x - along.x * t, point.y - a.y - along.y * t, point.z - a.z - along.z * t);
}

/**
 * The end of a measure made straight where it nearly is: an end within `near` of level with its start, or of plumb, or of
 * square to it, takes the start's own height or place, so a width is measured level and a height plumb. `near` says whether
 * a candidate may be taken: close enough to where the end was put (the view judges it in pixels; a test in centimetres),
 * and still on the surface or the edge the end is on.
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

/** Whether a point on the edge from `a` to `b` stands level with `from` along the way the edge runs: on an edge that runs
 * up, at the start's height; on one that runs across, straight above or beside it. */
export function levelOnEdge(from: Point3, point: Point3, a: Point3, b: Point3): boolean {
  return (['x', 'y', 'z'] as const).some(axis => Math.abs(b[axis] - a[axis]) > MEASURE_ON && Math.abs(point[axis] - from[axis]) < 1e-6);
}

export interface RulerMark { /** Along the measure from its start (cm). */ readonly at: number; /** 0 a small mark, 1 a middle one, 2 a long one. */ readonly size: 0 | 1 | 2 }
/** The ruler's steps, finest first: the small mark's step in the unit shown, and how many of it make a middle and a long mark. */
const METRIC = [[.1, 5, 10], [1, 5, 10], [5, 2, 10], [10, 5, 10], [50, 2, 10], [100, 5, 10]] as const;
const INCHES = [[.125, 4, 8], [1, 6, 12], [6, 2, 6], [12, 3, 10]] as const;
/** The most marks one measure carries. */
const MOST_MARKS = 240;

/**
 * The ruler's marks along a measure: the finest step of the unit shown whose marks stay `least` pixels apart at
 * `pixelsPerCm`, so a measure seen close reads in millimetres and one seen from across the room in tens of centimetres.
 * The two ends carry no mark: the end dots stand there.
 */
export function rulerMarks(length: number, pixelsPerCm: number, inches = false, least = 6): RulerMark[] {
  const unit = inches ? 2.54 : 1, steps = inches ? INCHES : METRIC;
  const [small, middle, long] = steps.find(([step]) => step * unit * pixelsPerCm >= least && length / (step * unit) <= MOST_MARKS) ?? steps[steps.length - 1]!;
  const step = small * unit, marks: RulerMark[] = [];
  for (let k = 1; k * step < length - step * .25 && marks.length < MOST_MARKS; k++) marks.push({ at: k * step, size: k % long === 0 ? 2 : k % middle === 0 ? 1 : 0 });
  return marks;
}
