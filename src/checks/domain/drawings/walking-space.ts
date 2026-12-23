import type { Studio } from '../../../design/domain/studio/studio';
import { wallExtent } from '../../../design/domain/studio/studio';
import { wallUtilitySpec } from '../../../design/domain/studio/wall-utilities';
import { fixtureKind } from '../../../design/domain/studio/fixtures/fixture-kinds';
import { fixturePlace } from '../../../room/domain/fixtures/fixture-place';
import { furnishingKind } from '../../../design/domain/studio/furnishings/furnishing-kinds';
import { furnishingSolid, isFlat } from '../../../room/domain/furnishings/furnishing-place';
import { wallAgainst } from '../../../room/domain/scene-gaps';
import type { Obstacle as SolidBox } from '../../../room/domain/studio-obstacles';
import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { kitchenSpans, unitAxes } from '../../../furniture/domain/kitchen/kitchen-runs';
import { type P, mm } from '../../../basics/domain/drawings/drawing';
import { local, plan } from '../../../documents/domain/plan-symbols';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import { placePieces, wallGeometry, type DrawingInput, type PlacedPiece } from '../../../layout/domain/room-pieces';
import { extentCorners, planExtent } from '../../../documents/domain/top-drawing';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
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

type Turned = { readonly angle: number; readonly design: Pick<EditorDesign, 'product'> };
/** Which way two things face: 1 the same way, -1 each other, 0 a quarter turn apart. */
export const turnBetween = (a: { x: number; z: number }, b: { x: number; z: number }) => a.x * b.x + a.z * b.z;
/** Two kitchen fronts that face each other: someone works between them, not only walks past. */
export const workedBetween = (a: Turned, b: Turned | undefined): boolean =>
  !!b && standsInRuns(a.design) && standsInRuns(b.design) && turnBetween(unitAxes(a.angle).v, unitAxes(b.angle).v) <= -.5;
/** The free floor Design check and the editor ask for in front of a piece, in millimetres: enough to walk past, or to work
 * between two kitchen fronts (`two`: for two cooks). */
export const floorNeeded = (a: Turned, b: Turned | undefined) => workedBetween(a, b)
  ? { width: clearanceRule('nkba-single').workAisle, two: clearanceRule('nkba-multiple').workAisle } : { width: clearanceRule('project').walkway, two: null };

export interface Obstacle { key: string; group: string; points: readonly P[]; owners: readonly number[]; bottom: number; top: number; facing?: { x: number; z: number }; circulation?: boolean;
  /** What a person calls it, where it is not a piece with a mark: "wall", "bed". */
  name?: string;
  /** Its back is at a wall and nobody walks beside it: the floor along its side ends there and leads nowhere. */
  endsAtWall?: boolean }
export interface Clearance { piece: PlacedPiece; target: Obstacle; from: P; to: P; distance: number }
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

/** What stands in the room beside the pieces: furnishings that stand up (not a rug) and fixtures. One a person moves aside
 * (a stool) is in the way of a front, never of walking. */
export function thingsInRoom(studio: Studio | undefined): Obstacle[] {
  if (!studio) return [];
  const thing = (key: string, name: string, solid: SolidBox, rest: Pick<Obstacle, 'circulation' | 'endsAtWall'>): Obstacle => ({ key, group: key, name, owners: [],
    points: footprint(solid, solid.state.w, solid.state.d), bottom: solid.y, top: solid.y + solid.state.h, facing: unitAxes(solid.angle).v, ...rest });
  return [
    ...(studio.furnishings ?? []).filter(f => !isFlat(f)).map(f => {
      const kind = furnishingKind(f.kind), solid = furnishingSolid(f);
      return thing(solid.id, (kind?.name ?? 'furnishing').toLowerCase(), solid, { circulation: !kind?.movesAside,
        endsAtWall: !kind?.use.sides && !!wallAgainst({ x: f.x, z: f.z, angle: f.angle, d: f.depth }, studio) });
    }),
    ...(studio.fixtures ?? []).flatMap(f => {
      const place = fixturePlace(studio, f);
      return place ? [thing('fixture:' + f.id, (fixtureKind(f.kind)?.name ?? 'fixture').toLowerCase(), place.solid, { circulation: place.solid.y < .5, endsAtWall: true })] : [];
    }),
  ];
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

/** Which of the things in front of a piece bound the floor a person uses there. */
export type Bounds = (p: PlacedPiece, target: Obstacle) => boolean;
/** What the plan drawing measures to: a front, or a wall's room side, that looks back at the piece. */
export const facesBack: Bounds = (p, target) => !target.facing || turnBetween(target.facing, unitAxes(p.angle).v) <= -.5;
/** What a person walks between: its front, its back, or a side with floor to walk on past it. Beside a run that turns
 * the corner the floor ends at the wall, so nobody passes there. */
export const walkedPast: Bounds = (p, target) => !target.facing || Math.abs(turnBetween(target.facing, unitAxes(p.angle).v)) >= .5 || !target.endsAtWall;

/** The nearest point of a shape before the middle of a line, `half` long to each side: the shape in the line's own measure (x
 * along it, y out from it), from `least` out on. Over the whole length, so nothing narrow is missed. */
export function nearestAhead(shape: readonly P[], half: number, least = 0): P | undefined {
  const polygon = clip(clip(clip(shape, q => q.x + half), q => half - q.x), q => q.y - least);
  return polygon.length ? polygon.reduce((a, b) => b.y < a.y ? b : a) : undefined;
}

/** Minimum over the entire front width, including obstacle corners between the old three sample rays. */
export function clearance(p: PlacedPiece, solids: readonly Obstacle[], bounds: Bounds = facesBack): Clearance | undefined {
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
    if (!bounds(p, target)) continue;
    const nearest = nearestAhead(target.points.map(project), half);
    if (!nearest) continue;
    const distance = Math.round(nearest.y);
    if (!best || distance < best.distance) best = { piece: p, target, from: world({ x: nearest.x, y: 0 }), to: world(nearest), distance };
  }
  return best;
}

/** The tightest place between each pair of facing runs: a wall of units measures once, not once for every cabinet. */
export function tightestPerPair(pieces: readonly PlacedPiece[], solids: readonly Obstacle[], bounds: Bounds = facesBack): Clearance[] {
  const runs = new Map<string, Clearance>();
  for (const p of pieces.filter(p => !p.raised && !p.fixture)) {
    const gap = clearance(p, solids, bounds);
    if (!gap) continue;
    const key = [group(p), gap.target.group].sort().join('|'), prev = runs.get(key);
    if (!prev || gap.distance < prev.distance) runs.set(key, gap);
  }
  return [...runs.values()];
}

/** Pieces a person stands in front of: not a strip or a panel, not a wall unit or what stands on a worktop. */
export const stoodAt = (p: PlacedPiece) => !p.raised && !p.fixture && p.attachedTo === undefined && !installationKind(p.design);
/** The piece on the far side of a gap (a worktop has all the units under it: the nearest), else none: a wall, a bed. */
export function pieceAcross(pieces: readonly PlacedPiece[], { target, to }: Pick<Clearance, 'target' | 'to'>): PlacedPiece | undefined {
  const far = (p: PlacedPiece) => { const c = local(p, 0, 0); return Math.hypot(c.x - to.x, c.y - to.y); };
  return pieces.filter(p => target.owners.includes(p.id)).reduce((near, p) => !near || far(p) < far(near) ? p : near, undefined as PlacedPiece | undefined);
}
/** A run standing out from another (a peninsula) this close to its front is joined to it: a corner, not a way through. Drawing millimetres. */
const JOINED = 150;
/** Whether a gap is a way people use that is narrower than they need. */
export function tooNarrow(pieces: readonly PlacedPiece[], gap: Clearance): boolean {
  const { piece, target, distance } = gap, across = pieceAcross(pieces, gap);
  if (across && distance <= JOINED && Math.abs(turnBetween(target.facing!, unitAxes(piece.angle).v)) < .5) return false;
  return distance < floorNeeded(piece, across).width;
}
/** Every way between two facing runs that is too narrow, at its tightest place. */
export const narrowWays = (pieces: readonly PlacedPiece[], solids: readonly Obstacle[]) => tightestPerPair(pieces.filter(stoodAt), solids, walkedPast).filter(gap => tooNarrow(pieces, gap));
/** Whether the floor in front of one piece, as it stands now, is too narrow to walk past: what the editor says while the
 * piece is moved, by the measure Design check reports it with. */
export function tightInFront(studioCtx: StudioContext, input: DrawingInput, id: number): boolean {
  const pieces = placePieces(studioCtx, input), piece = pieces.find(p => p.id === id);
  if (!piece || !stoodAt(piece)) return false;
  const gap = clearance(piece, [...obstacles(studioCtx, input.studio, pieces), ...thingsInRoom(input.studio)], walkedPast);
  return !!gap && tooNarrow(pieces, gap);
}
