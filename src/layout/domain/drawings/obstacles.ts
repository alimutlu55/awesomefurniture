import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { wallUtilitySpec } from '../../../design/domain/studio/wall-utilities';
import { extentCorners, planExtent } from '../../../furniture/domain/drawings/plan-extent';
import { type Studio, wallExtent } from '../../../design/domain/studio/studio';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { kitchenSpans } from '../../../furniture/domain/kitchen/kitchen-runs';
import { local, plan } from '../../../basics/domain/drawings/plan-point';
import { wallGeometry } from '../room-pieces';
import { mm, type P } from '../../../basics/domain/drawings/drawing';

export interface Obstacle { key: string; group: string; points: readonly P[]; owners: readonly number[]; bottom: number; top: number; facing?: { x: number; z: number }; circulation?: boolean;
  /** What a person calls it, where it is not a piece with a mark: "wall", "bed". */
  name?: string;
  /** Its back is at a wall and nobody walks beside it: the floor along its side ends there and leads nowhere. */
  endsAtWall?: boolean }

export const footprint = (p: Pick<PlacedPiece, 'x' | 'z' | 'angle'>, w: number, d: number) =>
  [local(p, -w / 2, -d / 2), local(p, w / 2, -d / 2), local(p, w / 2, d / 2), local(p, -w / 2, d / 2)];

export const group = (p: PlacedPiece) => {
  const { v } = unitAxes(p.angle);
  return p.wall ?? `run:${mm(p.angle)}:${mm(p.x * v.x + p.z * v.z + p.design.d / 2)}`;
};

/** Solid floor obstructions: furniture, actual worktop overhangs, wall solids and radiator projections.
 * Floor-level doors/archways are gaps. Window walls still obstruct walking underneath their sills. */
export function obstacles(studioCtx: StudioContext, studio: Studio | undefined, pieces: readonly PlacedPiece[]): Obstacle[] {
  const out: Obstacle[] = pieces.filter(p => !p.fixture).map(p => ({ key: 'piece:' + p.id, group: group(p), owners: [p.id],
    points: extentCorners(p, planExtent(studioCtx, p.design)), bottom: p.y, top: p.y + p.design.h, facing: unitAxes(p.angle).v, circulation: p.y < .5, endsAtWall: p.wall !== null }));
  for (const span of kitchenSpans(studioCtx, pieces.map(p => ({ ...p, state: p.design })))) {
    if (span.kind !== 'worktop') continue;
    const owners = span.units.map(Number), owner = pieces.find(p => p.id === owners[0])!;
    out.push({ key: 'worktop:' + owners.join(','), group: group(owner), owners,
      points: footprint(span, span.length, span.depth), bottom: span.y, top: span.y + span.height, facing: unitAxes(span.angle).v, circulation: true, endsAtWall: owner.wall !== null });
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
      if (end > start) out.push({ key: wall.id, group: wall.id, owners: [], bottom: 0, top: wall.height, facing: { x: l.nx, z: l.nz }, circulation: true, name: 'wall', endsAtWall: true,
        points: [at(start, -half), at(end, -half), at(end, half), at(start, half)] });
      start = Math.max(start, b!);
    }
    for (const o of g.openings.filter(o => o.kind === 'radiator')) {
      const depth = wallUtilitySpec(o.kind)?.depth ?? 10, a = o.offset - o.width / 2, b = o.offset + o.width / 2;
      out.push({ key: o.id, group: o.id, owners: [], bottom: o.sill, top: o.sill + o.height, facing: { x: l.nx, z: l.nz }, circulation: true, name: o.kind, endsAtWall: true,
        points: [at(a, half), at(b, half), at(b, half + depth), at(a, half + depth)] });
    }
  }
  return out;
}
