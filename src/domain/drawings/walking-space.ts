import type { Studio } from '../studio/studio';
import { wallExtent } from '../studio/studio';
import { wallUtilitySpec } from '../studio/wall-utilities';
import { kitchenSpans, unitAxes } from '../kitchen/kitchen-runs';
import { type P, mm } from './drawing';
import { local, plan } from './plan-symbols';
import { wallGeometry, type PlacedPiece } from './room-pieces';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Walking space: the free floor in front of a piece, and how much of it a person needs. One measure and one set of
 * figures, read by the plan drawing (plan-clearances.ts) and by Design check (engine/rules/clearance-pack.ts).
 * Distances are in drawing millimetres. The figures are planning recommendations, not a building-code certification.
 */
export const CLEARANCE_PROFILES = [
  { key: 'nkba-single', label: 'NKBA · one cook', walkway: 914, workAisle: 1067, source: 'NKBA planning guidelines 6–7 (recommendation)' },
  { key: 'nkba-multiple', label: 'NKBA · multiple cooks', walkway: 914, workAisle: 1219, source: 'NKBA planning guidelines 6–7 (recommendation)' },
  { key: 'project', label: 'Project · 900 mm', walkway: 900, workAisle: 900, source: 'Project review reference (not a code requirement)' },
] as const;
export type ClearanceProfile = typeof CLEARANCE_PROFILES[number]['key'];
export const clearanceRule = (key: ClearanceProfile = 'project') => CLEARANCE_PROFILES.find(p => p.key === key)!;

export interface Obstacle { key: string; group: string; points: readonly P[]; owners: readonly number[]; bottom: number; top: number; facing?: { x: number; z: number }; circulation?: boolean }
export interface Clearance { piece: PlacedPiece; target: Obstacle; from: P; to: P; distance: number }
const footprint = (p: Pick<PlacedPiece, 'x' | 'z' | 'angle'>, w: number, d: number) =>
  [local(p, -w / 2, -d / 2), local(p, w / 2, -d / 2), local(p, w / 2, d / 2), local(p, -w / 2, d / 2)];
export const group = (p: PlacedPiece) => {
  const { v } = unitAxes(p.angle);
  return p.wall ?? `run:${mm(p.angle)}:${mm(p.x * v.x + p.z * v.z + p.design.d / 2)}`;
};

/** Solid floor obstructions: furniture, actual worktop overhangs, wall solids and radiator projections.
 * Floor-level doors/archways are gaps. Window walls still obstruct walking underneath their sills. */
export function obstacles(studioCtx: StudioContext, studio: Studio | undefined, pieces: readonly PlacedPiece[]): Obstacle[] {
  const out: Obstacle[] = pieces.filter(p => !p.fixture).map(p => ({ key: 'piece:' + p.id, group: group(p), owners: [p.id],
    points: footprint(p, p.design.w, p.design.d), bottom: p.y, top: p.y + p.design.h, facing: unitAxes(p.angle).v, circulation: p.y < .5 }));
  for (const span of kitchenSpans(studioCtx, pieces.map(p => ({ ...p, state: p.design })))) {
    if (span.kind !== 'worktop') continue;
    const owners = span.units.map(Number), owner = pieces.find(p => p.id === owners[0])!;
    out.push({ key: 'worktop:' + owners.join(','), group: group(owner), owners,
      points: footprint(span, span.length, span.depth), bottom: span.y, top: span.y + span.height, facing: unitAxes(span.angle).v, circulation: true });
  }
  for (const wall of studio?.walls ?? []) {
    const g = wallGeometry(studio!, wall);
    if (!g) continue;
    const { line: l } = g, half = wall.thickness / 2;
    const at = (t: number, n: number) => plan(l.a.x + l.ux * t + l.nx * n, l.a.z + l.uz * t + l.nz * n);
    const extent = wallExtent(studio!, wall, l.length);
    const holes = g.openings.filter(o => (o.kind === 'door' || o.kind === 'archway') && o.sill <= .05);
    let start = extent.start;
    for (const [a, b] of [...holes.map(o => [o.offset - o.width / 2, o.offset + o.width / 2]), [extent.end, extent.end]]) {
      const end = Math.min(a!, extent.end);
      if (end > start) out.push({ key: wall.id, group: wall.id, owners: [], bottom: 0, top: wall.height, facing: { x: l.nx, z: l.nz }, circulation: true,
        points: [at(start, -half), at(end, -half), at(end, half), at(start, half)] });
      start = Math.max(start, b!);
    }
    for (const o of g.openings.filter(o => o.kind === 'radiator')) {
      const depth = wallUtilitySpec(o.kind)?.depth ?? 10, a = o.offset - o.width / 2, b = o.offset + o.width / 2;
      out.push({ key: o.id, group: o.id, owners: [], bottom: o.sill, top: o.sill + o.height, facing: { x: l.nx, z: l.nz }, circulation: true,
        points: [at(a, half), at(b, half), at(b, half + depth), at(a, half + depth)] });
    }
  }
  return out;
}

/** Clip a convex polygon against a half-plane. Distances and vertices are in drawing millimetres. */
function clip(points: readonly P[], distance: (p: P) => number): P[] {
  const out: P[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!, da = distance(a), db = distance(b);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  });
  return out;
}

/** Minimum over the entire front width, including obstacle corners between the old three sample rays. */
export function clearance(p: PlacedPiece, solids: readonly Obstacle[]): Clearance | undefined {
  const { u, v } = unitAxes(p.angle), front = local(p, 0, p.design.d / 2), half = mm(p.design.w) / 2 - 1;
  const overhang = Math.max(0, ...solids.filter(s => s.owners.includes(p.id)).flatMap(s => s.points)
    .map(q => (q.x - front.x) * v.x - (q.y - front.y) * v.z));
  const origin = { x: front.x + v.x * overhang, y: front.y - v.z * overhang };
  const project = (q: P): P => ({ x: (q.x - origin.x) * u.x - (q.y - origin.y) * u.z,
    y: (q.x - origin.x) * v.x - (q.y - origin.y) * v.z });
  const world = (q: P): P => ({ x: origin.x + q.x * u.x + q.y * v.x, y: origin.y - q.x * u.z - q.y * v.z });
  let best: Clearance | undefined;
  for (const target of solids) {
    if (target.owners.includes(p.id) || target.group === group(p) || !target.circulation) continue;
    if (target.facing && target.facing.x * v.x + target.facing.z * v.z > -.5) continue;
    let polygon = target.points.map(project);
    polygon = clip(clip(clip(polygon, q => q.x + half), q => half - q.x), q => q.y);
    if (!polygon.length) continue;
    const nearest = polygon.reduce((a, b) => b.y < a.y ? b : a), distance = Math.round(nearest.y);
    if (!best || distance < best.distance) best = { piece: p, target, from: world({ x: nearest.x, y: 0 }), to: world(nearest), distance };
  }
  return best;
}

/** The tightest place between each pair of facing runs: a wall of units measures once, not once for every cabinet. */
export function tightestPerPair(pieces: readonly PlacedPiece[], solids: readonly Obstacle[]): Clearance[] {
  const runs = new Map<string, Clearance>();
  for (const p of pieces.filter(p => !p.raised && !p.fixture)) {
    const gap = clearance(p, solids);
    if (!gap) continue;
    const key = [group(p), gap.target.group].sort().join('|'), prev = runs.get(key);
    if (!prev || gap.distance < prev.distance) runs.set(key, gap);
  }
  return [...runs.values()];
}
