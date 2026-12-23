import type { DrawingInput, PlacedPiece } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { footprint, group, type Obstacle, obstacles } from '../../../layout/domain/drawings/obstacles';
import { local } from '../../../basics/domain/drawings/plan-point';
import type { Studio } from '../../../design/domain/studio/studio';
import { fixtureKind } from '../../../design/domain/studio/fixtures/fixture-kinds';
import { fixturePlace } from '../../../room/domain/fixtures/fixture-place';
import { furnishingKind } from '../../../design/domain/studio/furnishings/furnishing-kinds';
import { furnishingSolid, isFlat } from '../../../room/domain/furnishings/furnishing-place';
import { wallAgainst } from '../../../room/domain/scene-gaps';
import type { Obstacle as SolidBox } from '../../../room/domain/studio-obstacles';
import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { type P, mm } from '../../../basics/domain/drawings/drawing';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import { placePieces } from '../../../layout/domain/room-pieces';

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

export interface Clearance { piece: PlacedPiece; target: Obstacle; from: P; to: P; distance: number }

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
