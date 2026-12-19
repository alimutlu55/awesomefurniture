import type { Board } from '../drawings/cabinet-boards';
import type { P } from '../drawings/drawing';
import { type Obstacle, overlapDepth } from '../drawings/plan-clearances';
import type { DrawingPiece } from '../drawings/room-pieces';
import { unitAxes } from '../kitchen/kitchen-runs';
import { tiltPoint, type Motion } from '../make/front-motions';
import { swingPose } from './hinge-kinematics';

type Bounds = Pick<Board, 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1'>;
type Placement = Pick<DrawingPiece, 'x' | 'y' | 'z' | 'angle'>;
type Solid = Pick<Obstacle, 'points' | 'bottom' | 'top'>;
export interface MovingFront {
  readonly boxes: readonly Bounds[];
  readonly motion: Motion;
  readonly pose: Placement;
  readonly owner: number;
}

export const swingRotation = (motion: Extract<Motion, { kind: 'swing' }>, travel: number) => -motion.dir * motion.angle * travel;

export function frontSolids(boxes: readonly Bounds[], pose: Placement, motion?: Motion, travel = 0): Solid[] {
  const { u, v } = unitAxes(pose.angle);
  if (motion?.kind === 'tilt') return boxes.flatMap(b => tiltedSolids(b, pose, motion, travel));
  const swing = motion?.kind === 'swing' ? swingPose(motion, travel) : null;
  const a = swing?.rotY ?? 0, c = Math.cos(a), s = Math.sin(a);
  const [px, pz] = motion?.kind === 'swing' ? motion.pivot : [0, 0];
  const dx = motion?.kind === 'glide' ? motion.by * travel : (swing?.dx ?? 0);
  const dz = motion?.kind === 'slide' ? motion.by * travel : (swing?.dz ?? 0);
  return boxes.map(b => ({
    bottom: pose.y + b.y0, top: pose.y + b.y1,
    points: ([[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]] as const).map(([x, z]) => {
      const t = px + dx + (x - px) * c + (z - pz) * s, n = pz + dz - (x - px) * s + (z - pz) * c;
      return { x: 10 * (pose.x + u.x * t + v.x * n), y: -10 * (pose.z + u.z * t + v.z * n) };
    }),
  }));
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
  const sorted = [...start, ...end].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (points: readonly P[]) => {
    const chain: P[] = [];
    for (const p of points) {
      while (chain.length > 1) {
        const a = chain.at(-2)!, b = chain.at(-1)!;
        if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break;
        chain.pop();
      }
      chain.push(p);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** How deep two solids stand in each other, mm. */
const depthOf = (a: Solid, b: Solid) => Math.min(10 * (Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom)), overlapDepth(a.points, b.points));

/** Whether a step of two solids is stopped by their meeting. `shut` is how deep they already stand in each other shut. */
function boxesContact(a: Solid, b: Solid, startA: Solid, startB: Solid, sweepA: Solid, sweepB: Solid, padding: number, shut: () => number) {
  const height = 10 * (Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom));
  const tolerance = .01; // mm, for floating-point noise and common-face contact
  if (height <= tolerance || overlapDepth(sweepA.points, sweepB.points, padding) <= tolerance) return false;
  // A pair that overlaps shut (fit-proof.ts reports it) moves apart and comes back to it, never deeper: what opens closes.
  const allowed = Math.max(depthOf(startA, startB), shut());
  return allowed <= tolerance || depthOf(a, b) > allowed + 1e-6;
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
export function solveFrontTravel(parts: readonly MovingFront[], fixed: readonly Solid[], room: readonly Obstacle[],
  desired: readonly number[], from: readonly number[] = parts.map(() => 0), stepMm = .25): (progress: number) => readonly number[] {
  const current = [...from], samples: number[][] = [[...current]], phases = [0];
  const speeds = parts.map(speed), at = (i: number, t: number) => {
    const p = parts[i]!;
    return frontSolids(p.boxes, p.pose, p.motion, t);
  };
  const poses = parts.map((_, i) => at(i, current[i]!)), shut = parts.map((_, i) => at(i, 0));
  // Discard pairs which cannot meet at any pose in this run.
  const ranges = poses.map((boxes, i) => boxes.map(b => ({ ...extent(b.points), bottom: b.bottom, top: b.top,
    reach: speeds[i]! * Math.abs(desired[i]! - current[i]!) })));
  const canMeet = (i: number, b: ReturnType<typeof extent> & Pick<Solid, 'bottom' | 'top'>, reach = 0) =>
    ranges[i]!.some(a => a.bottom < b.top && b.bottom < a.top
      && a.x0 - a.reach < b.x1 + reach && b.x0 - reach < a.x1 + a.reach
      && a.y0 - a.reach < b.y1 + reach && b.y0 - reach < a.y1 + a.reach);
  const solids = [...fixed, ...room].map(s => ({ ...s, ...extent(s.points) }));
  const blockers = parts.map((p, i) => solids.filter((b, j) => {
    const obstacle = room[j - fixed.length];
    return !(obstacle?.key === 'piece:' + p.owner) && canMeet(i, b);
  }));
  const neighbors = parts.map((_, i) => parts.flatMap((_, j) =>
    i !== j && ranges[j]!.some(b => canMeet(i, b, b.reach)) ? [j] : []));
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
        const boxes = at(i, value), old = poses[i]!, motion = parts[i]!.motion;
        const delta = Math.abs(value - current[i]!);
        // Radius × angle² / 8 bounds how far the circular arc bows past its chord.
        const padding = motion.kind === 'swing' || motion.kind === 'tilt' ? speeds[i]! * motion.angle * delta ** 2 / 8 : 0;
        const sweep = boxes.map((b, k) => ({ ...b, points: sweptPoints(old[k]!.points, b.points) }));
        return [i, { value, boxes, sweep, padding }] as const;
      }));
      const contact = (i: number, j: number, moveI: boolean, moveJ: boolean) => {
        const a = moveI ? next.get(i) : undefined, b = moveJ ? next.get(j) : undefined;
        return poses[i]!.some((startA, k) => poses[j]!.some((startB, l) =>
          boxesContact(a?.boxes[k] ?? startA, b?.boxes[l] ?? startB, startA, startB,
            a?.sweep[k] ?? startA, b?.sweep[l] ?? startB, (a?.padding ?? 0) + (b?.padding ?? 0), () => depthOf(shut[i]![k]!, shut[j]![l]!))));
      };
      // Recheck after a stop: another part might have counted on the stopped part moving out of its way.
      let stopped: number[];
      do {
        stopped = [...next].filter(([i, { boxes, sweep, padding }]) =>
          boxes.some((a, k) => blockers[i]!.some(b => boxesContact(a, b, poses[i]![k]!, b, sweep[k]!, b, padding, () => depthOf(shut[i]![k]!, b))))
          || neighbors[i]!.some(j => {
            if (!contact(i, j, true, true)) return false;
            // Keep the leaf that can move away when only the other leaf's advance causes contact.
            return !next.has(j) || contact(i, j, true, false) || !contact(i, j, false, true);
          })).map(([i]) => i);
        stopped.forEach(i => { active.delete(i); next.delete(i); });
      } while (stopped.length && next.size);
      if (!next.size) break;
      for (const [i, { value, boxes }] of next) { current[i] = value; poses[i] = boxes; }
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
