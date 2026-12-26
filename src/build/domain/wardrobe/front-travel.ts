import type { DrawingPiece } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { Obstacle } from '../../../layout/domain/drawings/obstacles';
import { overlapDepth } from '../../../basics/domain/drawings/overlap';
import type { Board } from '../../../furniture/domain/boards/cabinet-boards';
import type { P } from '../../../basics/domain/drawings/drawing';
import { tiltPoint, type Motion } from '../front-motions';
import { swingPose } from '../../../furniture/domain/wardrobe/hinge-kinematics';
import { common } from '../../../basics/domain/geometry/outline-overlap';
import { heightOver } from '../../../basics/domain/geometry/height-over';

/** A board as it moves: its box, and its front outline where it is not one (a door cut to a slope). */
type Bounds = Pick<Board, 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1' | 'outline'>;
type Placement = Pick<DrawingPiece, 'x' | 'y' | 'z' | 'angle'>;
/** An upright solid over its outline on the plan. Where its underside or its top slopes, `bottoms` and `tops` are their
 * heights over each of its `points`, and `bottom` and `top` the lowest and the highest of them. */
type Solid = Pick<Obstacle, 'points' | 'bottom' | 'top' | 'bottoms'> & { readonly tops?: readonly number[] };
export interface MovingFront {
  readonly boxes: readonly Bounds[];
  readonly motion: Motion;
  readonly pose: Placement;
  readonly owner: number;
}

export const swingRotation = (motion: Extract<Motion, { kind: 'swing' }>, travel: number) => -motion.dir * motion.angle * travel;

/** One stretch of a board across the front: a box, or one whose top and underside slope from its left end to its right. */
interface Stretch extends Bounds { readonly under?: readonly [number, number]; readonly over?: readonly [number, number]; readonly outline?: undefined }
/** A board as the stretches its outline is made of: between two of its corners it is as high as the edges over and under
 * them. A plain box is one stretch. */
function stretchesOf(b: Bounds): Stretch[] {
  if (!b.outline) return [b as Stretch];
  const line = b.outline, xs = [...new Set(line.map(p => p.x))].sort((p, q) => p - q);
  return xs.slice(1).flatMap((x1, i): Stretch[] => {
    const x0 = xs[i]!, mid = (x0 + x1) / 2;
    if (x1 - x0 < 1e-6) return [];
    const edges = line.flatMap((p, k) => {
      const q = line[(k + 1) % line.length]!, at = (x: number) => p.y + (q.y - p.y) * (x - p.x) / (q.x - p.x);
      return (p.x - mid) * (q.x - mid) < 0 ? [{ mid: at(mid), ends: [at(x0), at(x1)] as const }] : [];
    }).sort((p, q) => p.mid - q.mid);
    if (edges.length < 2) return [];
    const under = edges[0]!.ends, over = edges.at(-1)!.ends;
    return [{ x0, x1, z0: b.z0, z1: b.z1, y0: Math.min(...under), y1: Math.max(...over), under, over }];
  });
}
/** Heights over a box's corners (front left, front right, back right, back left) of an edge that slopes across it. */
const overCorners = (base: number, ends: readonly [number, number] | undefined) =>
  ends && Math.abs(ends[1] - ends[0]) > 1e-9 ? [base + ends[0], base + ends[1], base + ends[1], base + ends[0]] : undefined;

export function frontSolids(boards: readonly Bounds[], pose: Placement, motion?: Motion, travel = 0): Solid[] {
  const boxes = boards.flatMap(stretchesOf);
  const { u, v } = unitAxes(pose.angle);
  if (motion?.kind === 'tilt') return boxes.flatMap(b => tiltedSolids(b, pose, motion, travel));
  const swing = motion?.kind === 'swing' ? swingPose(motion, travel) : null;
  const a = swing?.rotY ?? 0, c = Math.cos(a), s = Math.sin(a);
  const [px, pz] = motion?.kind === 'swing' ? motion.pivot : [0, 0];
  const dx = motion?.kind === 'glide' ? motion.by * travel : (swing?.dx ?? 0);
  const dz = motion?.kind === 'slide' ? motion.by * travel : (swing?.dz ?? 0);
  const corner = (x: number, z: number): P => {
    const t = px + dx + (x - px) * c + (z - pz) * s, n = pz + dz - (x - px) * s + (z - pz) * c;
    return { x: 10 * (pose.x + u.x * t + v.x * n), y: -10 * (pose.z + u.z * t + v.z * n) };
  };
  return boxes.map(b => {
    const bottoms = overCorners(pose.y, b.under), tops = overCorners(pose.y, b.over);
    return {
      bottom: pose.y + b.y0, top: pose.y + b.y1, ...(bottoms ? { bottoms } : {}), ...(tops ? { tops } : {}),
      points: [corner(b.x0, b.z0), corner(b.x1, b.z0), corner(b.x1, b.z1), corner(b.x0, b.z1)],
    };
  });
}

/** Slices a tilting board is held as: a slanted board is bounded closely by its slices' boxes, not one box round it all. */
const TILT_SLICES = 8;
/** A box tilted about a horizontal edge (tiltPoint), as the boxes round its slices up its height: each slice's corners
 * turned in height and depth, its width unchanged. They hold the slanted board whole and close to it. */
function tiltedSolids(b: Bounds, pose: Placement, motion: Extract<Motion, { kind: 'tilt' }>, travel: number): Solid[] {
  const { u, v } = unitAxes(pose.angle), step = (b.y1 - b.y0) / TILT_SLICES;
  return Array.from({ length: TILT_SLICES }, (_, k) => {
    const lo = b.y0 + k * step, hi = lo + step;
    const turned = ([[lo, b.z0], [hi, b.z0], [hi, b.z1], [lo, b.z1]] as const).map(([y, z]) => tiltPoint(motion, travel, y, z));
    const ys = turned.map(p => p[0]), zs = turned.map(p => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs);
    return {
      bottom: pose.y + Math.min(...ys), top: pose.y + Math.max(...ys),
      points: ([[b.x0, z0], [b.x1, z0], [b.x1, z1], [b.x0, z1]] as const).map(([t, n]) =>
        ({ x: 10 * (pose.x + u.x * t + v.x * n), y: -10 * (pose.z + u.z * t + v.z * n) })),
    };
  });
}

/** Hull of two nearby positions of the same rectangle. The corner arcs can bow slightly outside it. */
function sweptPoints(start: readonly P[], end: readonly P[]): P[] {
  const sorted: P[] = [];
  // From left to right, and upwards where they stand above each other; a few points, so each is put in its place.
  for (const from of [start, end]) for (const p of from) {
    let i = sorted.length;
    for (; i > 0 && (p.x - sorted[i - 1]!.x || p.y - sorted[i - 1]!.y) < 0; i--) sorted[i] = sorted[i - 1]!;
    sorted[i] = p;
  }
  const hull: P[] = [];
  /** One side of the hull, from the point at `i` along `by`; its last point begins the other side. */
  const side = (i: number, by: number) => {
    const first = hull.length;
    for (; i >= 0 && i < sorted.length; i += by) {
      const p = sorted[i]!;
      while (hull.length - first > 1) {
        const a = hull[hull.length - 2]!, b = hull[hull.length - 1]!;
        if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break;
        hull.pop();
      }
      hull.push(p);
    }
    hull.pop();
  };
  side(0, 1);
  side(sorted.length - 1, -1);
  return hull;
}

/** How far two solids stand beside each other in height, mm, wherever they are on the plan. */
const levelMm = (a: Solid, b: Solid) => 10 * (Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom));
const slopes = (s: Solid) => !!s.bottoms || !!s.tops;
/** How far two solids stand beside each other in height over a part of the plan both are over, mm. */
function levelOver(area: readonly P[], a: Solid, b: Solid): number {
  if (!area.length) return 0;
  const topA = heightOver(a.points, a.tops, a.top), topB = heightOver(b.points, b.tops, b.top);
  const underA = heightOver(a.points, a.bottoms, a.bottom), underB = heightOver(b.points, b.bottoms, b.bottom);
  return 10 * Math.min(Math.max(...area.map(p => topA(p) - underB(p))), Math.max(...area.map(p => topB(p) - underA(p))));
}
/** How deep two solids stand in each other, mm. */
const depthOf = (a: Solid, b: Solid) =>
  Math.min(slopes(a) || slopes(b) ? levelOver(common(a.points, b.points), a, b) : levelMm(a, b), overlapDepth(a.points, b.points));

/** For floating-point noise and common-face contact, mm. */
const TOLERANCE = .01;

/** A solid's part in one step: where it stands before and after it, how far its corners have gone by then since the run
 * began (mm), and where it stands shut. */
interface Leg {
  readonly from: Solid;
  readonly to: Solid;
  readonly shut: Solid;
  readonly goneBefore: number;
  readonly gone: number;
  /** The outline it sweeps, once something is near enough to ask (sweptBy). */
  swept: readonly P[] | null;
}
const still = (s: Solid, shut: Solid, gone = 0): Leg => ({ from: s, to: s, shut, goneBefore: gone, gone, swept: s.points });
const sweptBy = (leg: Leg) => leg.swept ??= sweptPoints(leg.from.points, leg.to.points);
const between = (p: P, q: P) => { const x = q.x - p.x, y = q.y - p.y; return Math.sqrt(x * x + y * y); };

function legTo(old: Leg, to: Solid): Leg {
  const from = old.to, far = to.points.reduce((most, p, i) => Math.max(most, between(from.points[i]!, p)), 0);
  return { from, to, shut: old.shut, goneBefore: old.gone, gone: old.gone + far, swept: null };
}

/** Two solids side by side in height, by their places in their parts, and what kept them apart when last asked. */
interface Pair {
  readonly k: number;
  readonly l: number;
  /** The edge that parted them: the next step tries it first. */
  edge: number;
  /** How far the two may have gone, together, before they can be near each other, mm. */
  until: number;
  /** Whether that can be told: both are boxes, and the first is no mere line. */
  readonly boxes: boolean;
  /** Whether both keep their height as they go: neither tilts. */
  readonly level: boolean;
}
/** The pairs of `ours` and `theirs` that may meet. Only what tilts changes its height, so all others of different heights
 * are left out once. What stands in the room (`box` false) may have any outline. */
const pairsOf = (ours: readonly Solid[], theirs: readonly (Solid & { readonly box?: boolean })[], tilts: boolean): Pair[] => ours.flatMap((a, k) => {
  const [p, q, r] = a.points, thick = between(p!, q!) > 1 && between(q!, r!) > 1;
  return theirs.flatMap((b, l) => tilts || levelMm(a, b) > TOLERANCE ? [{ k, l, edge: 0, until: -Infinity, boxes: thick && b.box !== false, level: !tilts }] : []);
});

/** What must be left between two outlines for `parted` to be sure of an edge, mm: see there. */
const NEAR = .1;
/** Whether a step's two outlines overlap no more than TOLERANCE along some edge of either (overlapDepth, asked only that,
 * so any edge will do). Outlines a distance apart have such an edge until they have gone that distance: the nearest
 * points of two boxes are either on an edge, which parts them by all of it, or two corners, and as a box's corner (and its
 * sweep's) is square or wider, one of the edges there is within 45° of the line between them and parts them by over
 * 0.7 of it. */
function parted(a: Leg, b: Leg, padding: number, pair: Pair): boolean {
  if (a.gone + b.gone + 2 * padding + NEAR <= pair.until) return true;
  const p = sweptBy(a), q = sweptBy(b), edges = p.length + q.length;
  for (let tried = 0, e = pair.edge < edges ? pair.edge : 0; tried < edges; tried++, e = e + 1 < edges ? e + 1 : 0) {
    const polygon = e < q.length ? q : p, i = e < q.length ? e : e - q.length;
    const from = polygon[i]!, to = polygon[i + 1 < polygon.length ? i + 1 : 0]!, x = to.y - from.y, y = from.x - to.x;
    const length = Math.hypot(x, y);
    if (length < .01) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const v of p) { const at = v.x * x + v.y * y; if (at < a0) a0 = at; if (at > a1) a1 = at; }
    for (const v of q) { const at = v.x * x + v.y * y; if (at < b0) b0 = at; if (at > b1) b1 = at; }
    const overlap = (Math.min(a1, b1) - Math.max(a0, b0)) / length;
    if (overlap + padding > TOLERANCE) continue;
    pair.edge = e;
    if (pair.boxes) pair.until = a.goneBefore + b.goneBefore - overlap;
    return true;
  }
  return false;
}

/** Whether a step's solid goes clear under another whose underside slopes (a ceiling), all of it, as if that slope went on
 * for ever. The slope comes no nearer than it falls over the way gone, so the gap tells how far that stays true. */
function clearUnder(a: Leg, b: Leg, padding: number, pair: Pair): boolean {
  const { points, bottoms, bottom } = b.to, gone = a.gone + b.gone;
  if (!bottoms) return false;
  if (gone + 2 * padding + NEAR <= pair.until) return true;
  const under = heightOver(points, bottoms, bottom), gap = Math.min(...a.to.points.map((p, i) => under(p) - (a.to.tops?.[i] ?? a.to.top)));
  if (gap < 0) return false;
  const [o, x, y] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }].map(under) as [number, number, number];
  // What tilts changes its height as it goes: its gap tells nothing of the next step.
  if (pair.level) pair.until = gone + gap / Math.hypot(x - o, y - o);
  return true;
}

/** Whether a step of two solids is stopped by their meeting. */
function stopsStep(a: Leg, b: Leg, padding: number, pair: Pair): boolean {
  if (levelMm(a.to, b.to) <= TOLERANCE || clearUnder(a, b, padding, pair) || parted(a, b, padding, pair)) return false;
  // One over the other, where either slopes, still clears it: they meet only where the two are level.
  if ((slopes(a.to) || slopes(b.to)) && levelOver(common(sweptBy(a), sweptBy(b)), a.to, b.to) <= TOLERANCE) return false;
  // A pair that overlaps shut (fit-proof.ts reports it) moves apart and comes back to it, never deeper: what opens closes.
  const allowed = Math.max(depthOf(a.from, b.from), depthOf(a.shut, b.shut));
  return allowed <= TOLERANCE || depthOf(a.to, b.to) > allowed + 1e-6;
}

/** What may be in the way of one moving box, and how far it may have gone before it can be near any of it, mm. */
interface Way { readonly k: number; readonly pairs: readonly Pair[]; until: number }

/** Whether a step of a box is stopped by what stands in its way. */
function stopsAt(leg: Leg, way: Way, standing: readonly Leg[], padding: number): boolean {
  if (leg.gone + 2 * padding + NEAR <= way.until) return false;
  let until = Infinity;
  for (const pair of way.pairs) {
    if (stopsStep(leg, standing[pair.l]!, padding, pair)) return true;
    until = Math.min(until, pair.until);
  }
  way.until = until;
  return false;
}

function extent(points: readonly P[]) {
  return { x0: Math.min(...points.map(p => p.x)), x1: Math.max(...points.map(p => p.x)),
    y0: Math.min(...points.map(p => p.y)), y1: Math.max(...points.map(p => p.y)) };
}

/** Maximum distance a corner moves per unit travel, in mm. */
function speed(part: MovingFront): number {
  const { motion, boxes } = part;
  if (motion.kind === 'tilt') {
    const [y, z] = motion.pivot;
    return Math.abs(motion.angle) * 10 * Math.max(0, ...boxes.map(b =>
      Math.hypot(Math.max(Math.abs(b.y0 - y), Math.abs(b.y1 - y)), Math.max(Math.abs(b.z0 - z), Math.abs(b.z1 - z)))));
  }
  if (motion.kind !== 'swing') return Math.abs(motion.by) * 10;
  const [x, z] = motion.pivot;
  const throwMargin = motion.hinge ? 45 : 0;
  return throwMargin + Math.abs(motion.angle) * 10 * Math.max(0, ...boxes.map(b =>
    Math.hypot(Math.max(Math.abs(b.x0 - x), Math.abs(b.x1 - x)), Math.max(Math.abs(b.z0 - z), Math.abs(b.z1 - z)))));
}

/** Solve once per target change. Drawers retract before doors move and extend after doors stop. The same
 * path can be played backwards. Check intermediate poses even when the requested final pose is clear.
 * `stepMm`: how far a corner moves between two poses. The room swept between them is checked whole, so a longer step
 * never misses a part; it only finds less exactly where a front stops. */
export function solveFrontTravel(fronts: readonly MovingFront[], fixed: readonly Solid[], room: readonly Obstacle[],
  desired: readonly number[], from: readonly number[] = fronts.map(() => 0), stepMm = .25): (progress: number) => readonly number[] {
  const parts = fronts.map(f => ({ ...f, boxes: f.boxes.flatMap(stretchesOf) }));
  const current = [...from], samples: number[][] = [[...current]], phases = [0];
  const speeds = parts.map(speed), at = (i: number, t: number) => {
    const p = parts[i]!;
    return frontSolids(p.boxes, p.pose, p.motion, t);
  };
  const poses = parts.map((_, i) => at(i, current[i]!)), shut = parts.map((_, i) => at(i, 0));
  // Discard pairs which cannot meet at any pose in this run.
  const ranges = poses.map((boxes, i) => boxes.map(b => {
    const reach = speeds[i]! * Math.abs(desired[i]! - current[i]!), rises = parts[i]!.motion.kind === 'tilt' ? reach / 10 : 0;
    return { ...extent(b.points), bottom: b.bottom - rises, top: b.top + rises, reach };
  }));
  const canMeet = (i: number, b: ReturnType<typeof extent> & Pick<Solid, 'bottom' | 'top'>, reach = 0) =>
    ranges[i]!.some(a => a.bottom < b.top && b.bottom < a.top
      && a.x0 - a.reach < b.x1 + reach && b.x0 - reach < a.x1 + a.reach
      && a.y0 - a.reach < b.y1 + reach && b.y0 - reach < a.y1 + a.reach);
  const solids = [...fixed, ...room].map((s, i) => ({ ...s, ...extent(s.points), box: i < fixed.length }));
  const blockers = parts.map((p, i) => solids.filter((b, j) => {
    const of = room[j - fixed.length]?.of;
    return !(of?.family === 'cabinet' && of.id === String(p.owner)) && canMeet(i, b);
  }));
  const neighbors = parts.map((_, i) => parts.flatMap((_, j) =>
    i !== j && ranges[j]!.some(b => canMeet(i, b, b.reach)) ? [j] : []));
  const standing = poses.map((boxes, i) => boxes.map((b, k) => still(b, shut[i]![k]!)));
  const inTheWay = blockers.map(bs => bs.map(b => still(b, b))), tilts = parts.map(p => p.motion.kind === 'tilt');
  const ways = blockers.map((bs, i) => poses[i]!.map((box, k): Way => ({ k, pairs: pairsOf([box], bs, tilts[i]!), until: -Infinity })));
  const beside = neighbors.map((js, i) => new Map(js.map(j => [j, pairsOf(poses[i]!, poses[j]!, tilts[i]! || tilts[j]!)])));
  const groups = [
    parts.map((p, i) => p.motion.kind === 'slide' && desired[i]! < current[i]! ? i : -1),
    parts.map((p, i) => p.motion.kind !== 'slide' && desired[i]! < current[i]! ? i : -1),
    parts.map((p, i) => p.motion.kind !== 'slide' && desired[i]! > current[i]! ? i : -1),
    parts.map((p, i) => p.motion.kind === 'slide' && desired[i]! > current[i]! ? i : -1),
  ].map(group => group.filter(i => i >= 0));
  for (const group of groups) {
    if (!group.length) continue;
    // At most `stepMm` of corner movement per sample, including the thick edge of a swinging leaf.
    const steps = Math.max(1, Math.ceil(Math.max(...group.map(i => speeds[i]! * Math.abs(desired[i]! - current[i]!))) / stepMm));
    const start = [...current], active = new Set(group);
    for (let step = 1; step <= steps && active.size; step++) {
      const next = new Map([...active].map(i => {
        const value = start[i]! + (desired[i]! - start[i]!) * step / steps;
        const old = standing[i]!, motion = parts[i]!.motion;
        const delta = Math.abs(value - current[i]!);
        // Radius × angle² / 8 bounds how far the circular arc bows past its chord.
        const padding = motion.kind === 'swing' || motion.kind === 'tilt' ? speeds[i]! * motion.angle * delta ** 2 / 8 : 0;
        const legs = at(i, value).map((to, k) => legTo(old[k]!, to));
        return [i, { value, legs, padding }] as const;
      }));
      const contact = (i: number, j: number, moveI: boolean, moveJ: boolean) => {
        const a = moveI ? next.get(i) : undefined, b = moveJ ? next.get(j) : undefined;
        const ours = a?.legs ?? standing[i]!, theirs = b?.legs ?? standing[j]!, padding = (a?.padding ?? 0) + (b?.padding ?? 0);
        return beside[i]!.get(j)!.some(pair => stopsStep(ours[pair.k]!, theirs[pair.l]!, padding, pair));
      };
      // Recheck after a stop: another part might have counted on the stopped part moving out of its way.
      let stopped: number[];
      do {
        stopped = [...next].filter(([i, { legs, padding }]) =>
          ways[i]!.some(way => stopsAt(legs[way.k]!, way, inTheWay[i]!, padding))
          || neighbors[i]!.some(j => {
            if (!contact(i, j, true, true)) return false;
            // Keep the leaf that can move away when only the other leaf's advance causes contact.
            return !next.has(j) || contact(i, j, true, false) || !contact(i, j, false, true);
          })).map(([i]) => i);
        stopped.forEach(i => { active.delete(i); next.delete(i); });
      } while (stopped.length && next.size);
      if (!next.size) break;
      for (const [i, { value, legs }] of next) { current[i] = value; standing[i] = legs.map(l => still(l.to, l.shut, l.gone)); }
      samples.push([...current]);
    }
    const last = samples.length - 1;
    if (last > phases.at(-1)!) phases.push(last);
  }
  return progress => {
    // Each stage gets time on screen, even if its travel is short compared with the next stage.
    const at = Math.max(0, Math.min(1, progress)) * (phases.length - 1), phase = Math.floor(at);
    const start = phases[phase]!, end = phases[phase + 1] ?? start;
    const step = start + (end - start) * (at - phase), i = Math.floor(step);
    const a = samples[i]!, b = samples[i + 1] ?? a;
    return a.map((v, j) => v + (b[j]! - v) * (step - i));
  };
}
