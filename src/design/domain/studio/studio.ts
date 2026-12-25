/**
 * Studio: the room the wardrobes stand in. Plain data in scene centimetres: the same x/z floor
 * coordinates as a wardrobe's position (a wardrobe's x/z is its centre; at angle 0 its back is at -z
 * and its front faces +z).
 *
 * A room is corners joined by walls. A wall runs from corner `a` to corner `b`; its room side is the
 * side a wardrobe placed against it faces. Walls run so the room is in front of them: a wall from
 * left to right (-x to +x) has the room at +z. Moving a corner stretches every wall that meets there,
 * so a closed room stays closed while it is edited.
 *
 * Openings (doors, windows, archways) sit on a wall, measured along it from corner `a`.
 * Ceilings that come down into the room (under a staircase, a landing, a sloped roof, a beam or boxing)
 * run along a wall too: see studio-ceiling.ts.
 */
import type { BoundaryPoint } from '../../../basics/domain/geometry/boundary';
import type { StudioTemplateId } from './studio-templates';
import type { OpeningKind } from './wall-utilities';
export type { OpeningKind, WallUtilityKind, StructuralOpeningKind } from './wall-utilities';

export interface StudioCorner { readonly id: string; readonly x: number; readonly z: number }
export type WallFinish = 'matte' | 'eggshell' | 'satin';

export interface BoundaryControl { readonly index: number; readonly u: number }
export interface SurfaceBoundary {
  readonly outline?: readonly BoundaryPoint[] | undefined;
  /** The same part seen from the other side, as a closed outline (`t` across, `y` up): a wall's cross-section
   * (`t` from its room face, negative into the wall), the side of a shape along a wall (`t` out from the wall's
   * face), or the front of a roof sloping to its wall (`t` along the wall, as an opening's offset). The solid is
   * what both outlines allow. Absent: the other side is plain. */
  readonly section?: readonly BoundaryPoint[] | undefined;
  /** Only user-created points become controls; construction corners stay quiet. */
  readonly boundaryControls?: readonly BoundaryControl[] | undefined;
}

export interface StudioWall extends SurfaceBoundary {
  readonly id: string;
  readonly a: string;
  readonly b: string;
  /** Centred on the line from a to b. */
  readonly thickness: number;
  readonly height: number;
  /** Optional for compatibility with rooms saved before wall paint controls. */
  readonly color?: string | undefined;
  readonly finish?: WallFinish | undefined;
  /** The maker's paint the colour is (`brand:code`, paints/paint-catalogue.ts); absent for the plain colours. */
  readonly paint?: string | undefined;
}

export interface StudioOpening {
  /** Renovation intent; absent means unconfirmed, never inferred from placement. */
  status?: import('./service-status').ServiceStatus | undefined;
  label?: string | undefined;
  readonly id: string;
  readonly wall: string;
  readonly kind: OpeningKind;
  /** Distance from the wall's corner `a` to the opening's centre. */
  readonly offset: number;
  readonly width: number;
  readonly height: number;
  /** Height of the opening's bottom above the floor: 0 for doors and archways. */
  readonly sill: number;
  /** Room side looking at the wall; absent means handing is unconfirmed. */
  readonly hinge?: 'left' | 'right' | undefined;
  readonly swing?: 'in' | 'out' | undefined;
}

/** A point of a ceiling's underside: `y` cm above the floor at `t`, measured along its run. */
export interface CeilingPoint { readonly t: number; readonly y: number }

/** A part of the ceiling that comes down into the room, along a wall: the underside of a staircase, a
 * landing, a sloped roof, a beam or a boxing. Its underside follows `profile`, like a wardrobe's top:
 * - `run: 'along'`: the height changes along the wall (`t` from the wall's corner `a`, as an opening's
 *   offset) and stays level for `depth` into the room, as under a staircase that runs beside the wall.
 * - `run: 'across'`: the height changes with the distance from the wall's face (`t` from 0) and stays
 *   level along the whole wall, as under a roof sloping down to the wall. It reaches its last point.
 * Two points at one `t` are a vertical step. Where several cover a spot, the lowest counts. */
export interface StudioCeiling extends SurfaceBoundary {
  readonly id: string;
  readonly wall: string;
  readonly run: 'along' | 'across';
  readonly depth: number;
  readonly profile: readonly CeilingPoint[];
  /** Height change at the room-facing edge; the wall profile remains fixed. Along-wall ceilings only. */
  readonly edgeRise?: number | undefined;
}

/** A toilet, a basin or another fixture (fixtures/fixture-kinds.ts) against a wall: `offset` from the wall's corner `a`
 * to its middle, as an opening's. Its back stands against the wall, or against a boxing in front of the wall there
 * (derived, never stored), so making the boxing deeper brings it forward. `width` runs along the wall, `depth` out
 * from what is behind it, and `height` is what its kind names (a toilet's seat, a basin's rim). */
export interface StudioFixture {
  readonly id: string;
  readonly wall: string;
  readonly kind: string;
  readonly type: string;
  readonly offset: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** Finishes by group (fixture-kinds.ts FINISHES); absent means the first of each. */
  readonly ceramic?: string | undefined;
  readonly metal?: string | undefined;
  readonly front?: string | undefined;
  /** A basin's tap: on the basin (absent) or on the wall. */
  readonly tap?: 'deck' | 'wall' | undefined;
}

/** A bed, a rug or other loose furniture (furnishings/furnishing-kinds.ts) standing on the floor: `x`/`z` is its middle
 * and at angle 0 its back is at -z, as a wardrobe's. Sizes in centimetres; finishes absent are the first of each group. */
export interface StudioFurnishing {
  readonly id: string;
  readonly kind: string;
  readonly type: string;
  readonly x: number;
  readonly z: number;
  readonly angle: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly fabric?: string | undefined;
  readonly wood?: string | undefined;
}

export interface Studio {
  readonly template: StudioTemplateId;
  readonly corners: readonly StudioCorner[];
  readonly walls: readonly StudioWall[];
  readonly openings: readonly StudioOpening[];
  /** Absent in rooms with a flat ceiling, so older projects stay as they were saved. */
  readonly ceilings?: readonly StudioCeiling[] | undefined;
  /** Absent in rooms without fixtures, so older projects stay as they were saved. */
  readonly fixtures?: readonly StudioFixture[] | undefined;
  /** Absent in rooms without furnishings, so older projects stay as they were saved. */
  readonly furnishings?: readonly StudioFurnishing[] | undefined;
  /** The board along the foot of its walls (skirting.ts), or none. Absent in rooms that never set it: the usual one. */
  readonly skirting?: 'none' | Skirting | undefined;
}

/** Limits a person can build within. Centimetres. */
export const STUDIO_LIMITS = Object.freeze({
  minWallLength: 5, maxWallLength: 2000,
  minThickness: 5, maxThickness: 60,
  minHeight: 100, maxHeight: 500,
  /** Opening edges keep this far from the wall's ends, so the frame has room. */
  openingMargin: 5,
  minOpeningWidth: 40,
  /** A ceiling's underside stays this high, and reaches at least this far into the room. */
  minCeilingHeight: 40, minCeilingDepth: 20,
});

/** Defaults for walls and openings people add. */
export const STUDIO_DEFAULTS = Object.freeze({
  thickness: 12, height: 260,
  door: { width: 80, height: 205, sill: 0 },
  window: { width: 120, height: 120, sill: 90 },
  archway: { width: 100, height: 210, sill: 0 },
  water: { width: 24, height: 20, sill: 50 },
  socket: { width: 16, height: 10, sill: 110 },
  duct: { width: 18, height: 18, sill: 215 },
  gas: { width: 12, height: 16, sill: 65 },
  radiator: { width: 80, height: 60, sill: 15 },
  switch: { width: 10, height: 10, sill: 105 },
});

/** The room's ceiling height: the top of its lowest wall, where the flat ceiling sits. */
export const roomHeight = (studio: Studio) => studio.walls.length ? Math.min(...studio.walls.map(w => w.height)) : STUDIO_DEFAULTS.height;

export const corner = (studio: Studio, id: string) => studio.corners.find(c => c.id === id);
export const wall = (studio: Studio, id: string) => studio.walls.find(w => w.id === id);

/** The wall's line and direction. Null if a corner is missing. */
export function wallLine(studio: Studio, w: StudioWall) {
  const a = corner(studio, w.a), b = corner(studio, w.b);
  if (!a || !b) return null;
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
  const ux = length ? dx / length : 1, uz = length ? dz / length : 0;
  // The room side: the direction a wardrobe against this wall faces (rotated from the wall's run).
  return { a, b, length, ux, uz, nx: -uz, nz: ux, angle: Math.atan2(-dz, dx) * 180 / Math.PI + 0 };
}

/** How many walls meet at a corner. */
export const cornerDegree = (studio: Studio, id: string) => studio.walls.filter(w => w.a === id || w.b === id).length;

/** Whether the wall turns at this corner (meets an angled wall or junction), rather than continuing straight. */
export function isTurningCorner(studio: Studio, w: StudioWall, cornerId: string): boolean {
  if (w.a !== cornerId && w.b !== cornerId) return false;
  const others = studio.walls.filter(o => o !== w && (o.a === cornerId || o.b === cornerId));
  if (others.length === 0) return false;
  if (others.length > 1) return true;
  const other = others[0]!, l1 = wallLine(studio, w), l2 = wallLine(studio, other);
  if (!l1 || !l2) return false;
  const u1x = w.b === cornerId ? l1.ux : -l1.ux, u1z = w.b === cornerId ? l1.uz : -l1.uz;
  const u2x = other.a === cornerId ? l2.ux : -l2.ux, u2z = other.a === cornerId ? l2.uz : -l2.uz;
  const cross = u1x * u2z - u1z * u2x, dot = u1x * u2x + u1z * u2z;
  return !(Math.abs(cross) < 0.05 && dot > 0.9);
}

/** Whether the wall meets another wall at an inside corner (concave room corner) where ambient light is occluded. */
export function isInsideCorner(studio: Studio, w: StudioWall, cornerId: string): boolean {
  if (w.a !== cornerId && w.b !== cornerId) return false;
  const others = studio.walls.filter(o => o !== w && (o.a === cornerId || o.b === cornerId));
  if (others.length === 0) return false;
  if (others.length > 1) return true;
  const other = others[0]!, l1 = wallLine(studio, w), l2 = wallLine(studio, other);
  if (!l1 || !l2) return false;
  const u1x = w.b === cornerId ? l1.ux : -l1.ux, u1z = w.b === cornerId ? l1.uz : -l1.uz;
  const u2x = other.a === cornerId ? l2.ux : -l2.ux, u2z = other.a === cornerId ? l2.uz : -l2.uz;
  const cross = u1x * u2z - u1z * u2x;
  return w.b === cornerId ? cross > 0.05 : cross < -0.05;
}

/** Where the wall's solid starts and ends along its line, measured from corner `a`. A wall that meets
 * another at a corner reaches half its thickness past it, so the two fill the corner between them. */
export function wallExtent(studio: Studio, w: StudioWall, length: number) {
  return {
    start: isTurningCorner(studio, w, w.a) ? -w.thickness / 2 : 0,
    end: length + (isTurningCorner(studio, w, w.b) ? w.thickness / 2 : 0),
  };
}

/** A wall as a solid box, in the form the collision rules use: centre, angle (degrees, like a
 * wardrobe's), length along the wall, thickness across it, height. */
export function wallBox(studio: Studio, w: StudioWall) {
  const line = wallLine(studio, w);
  if (!line) return null;
  const { start, end } = wallExtent(studio, w, line.length), mid = (start + end) / 2;
  return { id: 'wall:' + w.id, x: line.a.x + line.ux * mid, z: line.a.z + line.uz * mid, y: 0, angle: line.angle, length: end - start, thickness: w.thickness, height: w.height };
}

/** A wall's two faces: `front` is its room side (the side `wallLine`'s normal points to, where a piece against it
 * stands by default), `back` the other, which is a room's too where the wall divides two. */
export type WallSide = 'front' | 'back';

/** Whether the faces of two walls that meet at a corner stop there, in a step, rather than cross. Where one wall carries
 * the other on almost in line and they differ in thickness, their faces are nearly parallel and would cross far from the
 * corner, past the end of either wall's solid. `cos` and `sin` are those of the turn from one into the other. */
export const stepsAtCorner = (thickness: number, next: number, cos: number, sin: number): boolean =>
  cos > 0 && Math.abs(thickness - next) > Math.max(thickness, next) * Math.abs(sin);

/** One face of the wall on the floor (its room side unless `side` says the back): the length a tape measure reads
 * along it. At each end it runs to where it meets the face of the wall next round the corner on that side (at a
 * junction of several walls, the nearest one turning towards this face; its face towards this wall, whichever way it
 * was drawn); at a free end, or where the wall just carries straight on or almost (stepsAtCorner), it stops at the
 * corner. `start` and `end` are measured along the wall from corner `a`, on either side. */
export function wallFace(studio: Studio, w: StudioWall, side: WallSide = 'front') {
  const line = wallLine(studio, w);
  if (!line) return null;
  const s = side === 'back' ? -1 : 1, off = w.thickness / 2, x0 = line.a.x + line.nx * s * off, z0 = line.a.z + line.nz * s * off;
  /** Where this face crosses the face of the wall next round the corner, along this wall; `fallback` if none. */
  const meet = (id: string, fallback: number) => {
    // Out of the corner along this wall, and the way round from it towards this face.
    const out = id === w.a ? 1 : -1, dx = line.ux * out, dz = line.uz * out, sweep = s * out, at = id === w.a ? line.a : line.b;
    let next: { ex: number; ez: number; thickness: number; turn: number } | null = null;
    for (const other of studio.walls) {
      if (other === w || (other.a !== id && other.b !== id)) continue;
      const ol = wallLine(studio, other);
      if (!ol?.length) continue;
      const away = other.a === id ? 1 : -1, ex = ol.ux * away, ez = ol.uz * away;
      let turn = Math.atan2(sweep * (dx * ez - dz * ex), dx * ex + dz * ez);
      if (turn <= 1e-9) turn += 2 * Math.PI;
      if (!next || turn < next.turn) next = { ex, ez, thickness: other.thickness, turn };
    }
    if (!next) return fallback;
    const det = line.ux * next.ez - line.uz * next.ex;
    if (Math.abs(det) < 1e-6 || stepsAtCorner(w.thickness, next.thickness, -(dx * next.ex + dz * next.ez), det)) return fallback;
    // That wall's face towards this one: across it, back the way the sweep came.
    const qx = at.x + sweep * next.ez * next.thickness / 2 - x0, qz = at.z - sweep * next.ex * next.thickness / 2 - z0;
    return (qx * next.ez - qz * next.ex) / det;
  };
  const start = meet(w.a, 0), end = meet(w.b, line.length), at = (t: number) => ({ x: x0 + line.ux * t, z: z0 + line.uz * t });
  return { start, end, length: end - start, from: at(start), to: at(end) };
}

/** The next free id with a prefix: c1, c2... */
export function nextId(prefix: string, used: readonly { id: string }[]) {
  const n = used.reduce((m, { id }) => id.startsWith(prefix) ? Math.max(m, Number(id.slice(prefix.length)) || 0) : m, 0);
  return prefix + (n + 1);
}

/** Room bounds on the floor (wall thickness included), or null for an empty studio. */
export function studioBounds(studio: Studio) {
  const xs: number[] = [], zs: number[] = [];
  for (const w of studio.walls) {
    const line = wallLine(studio, w);
    if (!line) continue;
    const half = w.thickness / 2;
    for (const p of [line.a, line.b]) { xs.push(p.x - half, p.x + half); zs.push(p.z - half, p.z + half); }
  }
  if (!xs.length) return null;
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), height: Math.max(...studio.walls.map(w => w.height)) };
}

/**
 * The room's skirting board (baseboard): the board along the foot of every wall, on the wall's room side. Centimetres.
 * What it means for a piece standing against the wall is pieces/piece-skirting.ts.
 */
export interface Skirting {
  readonly height: number;
  /** How far it stands out from the wall's face. */
  readonly thickness: number;
}
