import type { PlacedBox } from './scene-gaps';
import { CASING_WIDTH } from './opening-fit';
import { wallExtent, wallFace, wallLine, type Studio, type StudioWall } from '../../design/domain/studio/studio';
import { isWallUtility } from '../../design/domain/studio/wall-utilities';

/**
 * The room's skirting board (baseboard): the board along the foot of every wall, on the wall's room side. Centimetres.
 * What it means for a piece standing against the wall is pieces/piece-skirting.ts.
 */
export interface Skirting {
  readonly height: number;
  /** How far it stands out from the wall's face. */
  readonly thickness: number;
}

/** What a room has when it says nothing: every room saved before the skirting could be set. */
export const DEFAULT_SKIRTING: Skirting = Object.freeze({ height: 8, thickness: 1.5 });
/** The sizes a person can set: from a thin strip to a tall period skirting. To confirm with a workshop. */
export const SKIRTING_LIMITS = Object.freeze({ minHeight: 2, maxHeight: 30, minThickness: .5, maxThickness: 4 });

/** The room's skirting; none where it was taken out of the room, or there is no room. */
export const skirtingOf = (studio: Studio | undefined): Skirting | undefined =>
  !studio || studio.skirting === 'none' ? undefined : studio.skirting ?? DEFAULT_SKIRTING;

/** Why this skirting cannot be, worded as what to do about it. */
export function skirtingProblem(skirting: Studio['skirting']): string | null {
  if (skirting === undefined || skirting === 'none') return null;
  const { minHeight, maxHeight, minThickness, maxThickness } = SKIRTING_LIMITS, { height, thickness } = skirting;
  if (!(height >= minHeight - .01 && height <= maxHeight + .01)) return `A skirting board must be ${minHeight}–${maxHeight} cm high.`;
  if (!(thickness >= minThickness - .01 && thickness <= maxThickness + .01)) return `A skirting board must be ${minThickness}–${maxThickness} cm thick.`;
  return null;
}

/** The room with this skirting: none, or a board whose sizes left out stay as they are (the usual board's where there
 * was none). */
export function setSkirting(studio: Studio, to: 'none' | { readonly height?: number | undefined; readonly thickness?: number | undefined }): Studio {
  const { height, thickness } = skirtingOf(studio) ?? DEFAULT_SKIRTING;
  return { ...studio, skirting: to === 'none' ? to : { height: to.height ?? height, thickness: to.thickness ?? thickness } };
}

/** Lengths along a wall, from its corner `a` as an opening's offset. */
export type Run = readonly [from: number, to: number];
/** What is left of these lengths once `taken` is gone from them. */
const without = (runs: readonly Run[], taken: readonly Run[]): Run[] => taken.reduce<readonly Run[]>((left, [from, to]) =>
  left.flatMap(([a, b]) => [[a, Math.min(b, from)] as const, [Math.max(a, to), b] as const].filter(([s, e]) => e - s > 1e-6)), runs) as Run[];

/** Where a wall has skirting, `taken` out of it: from end to end, stopping at the casing of a door or an archway. */
export function skirtingRuns(studio: Studio, w: StudioWall, taken: readonly Run[] = []): Run[] {
  const line = wallLine(studio, w);
  if (!line || !skirtingOf(studio)) return [];
  const { start, end } = wallExtent(studio, w, line.length), doors = studio.openings.filter(o => o.wall === w.id && !isWallUtility(o.kind) && o.sill < 1);
  return without([[start, end]], [...doors.map((o): Run => [o.offset - o.width / 2 - CASING_WIDTH, o.offset + o.width / 2 + CASING_WIDTH]), ...taken]);
}

/** A stretch of a wall's skirting that something on the floor stands in: from where to where along the wall (from its corner
 * `a`, as an opening's offset), how far into it from the skirting's face, and which side of what stands there is at that
 * wall; none where it stands at an angle to it. */
export interface SkirtingStretch { readonly wall: string; readonly from: number; readonly to: number; readonly reach: number; readonly side?: 'back' | 'left' | 'right' | undefined }

/** Standing in it by less than this is only touching it: a piece's place is saved to a millimetre. */
const TOUCH = .06;

/** Every stretch of the room's skirting a box on the floor stands in, at whichever of its sides a wall is. Each runs from
 * edge to edge of what stands there, but for a door or an archway behind it. */
export function skirtingUnder(studio: Studio | undefined, box: Pick<PlacedBox, 'x' | 'z' | 'angle' | 'w' | 'd'>): SkirtingStretch[] {
  const skirting = skirtingOf(studio), turn = box.angle * Math.PI / 180, u = { x: Math.cos(turn), z: -Math.sin(turn) }, f = { x: Math.sin(turn), z: Math.cos(turn) };
  if (!studio || !skirting) return [];
  const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => ({ x: box.x + i * u.x * box.w / 2 + j * f.x * box.d / 2, z: box.z + i * u.z * box.w / 2 + j * f.z * box.d / 2 }));
  return studio.walls.flatMap((w): SkirtingStretch[] => {
    const line = wallLine(studio, w), face = wallFace(studio, w);
    if (!line || !face) return [];
    // The box as the wall sees it: along it, and out from its face; then what of it is in the skirting's own thickness.
    let inside = corners.map(p => ({ t: face.start + (p.x - face.from.x) * line.ux + (p.z - face.from.z) * line.uz, out: (p.x - face.from.x) * line.nx + (p.z - face.from.z) * line.nz }));
    inside = clipped(clipped(inside, p => p.out + TOUCH), p => skirting.thickness - TOUCH - p.out);
    inside = clipped(clipped(inside, p => p.t - face.start), p => face.end - p.t);
    if (inside.length < 3) return [];
    const ts = inside.map(p => p.t), from = Math.min(...ts), to = Math.max(...ts), out = Math.max(0, Math.min(...inside.map(p => p.out)));
    const reach = Math.round((skirting.thickness - out) * 10) / 10, turned = (v: { readonly x: number; readonly z: number }) => line.nx * v.x + line.nz * v.z;
    const side: SkirtingStretch['side'] = turned(f) > .999 ? 'back' : turned(u) > .999 ? 'left' : turned(u) < -.999 ? 'right' : undefined;
    return skirtingRuns(studio, w).map(([a, b]) => ({ wall: w.id, from: Math.max(a, from), to: Math.min(b, to), reach, side })).filter(s => s.to - s.from > TOUCH);
  });
}

type At = { readonly t: number; readonly out: number };
/** The part of a convex outline where `keep` is not below zero. */
function clipped(outline: readonly At[], keep: (p: At) => number): At[] {
  return outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length]!, a = keep(p), b = keep(q), k = a / (a - b);
    const cross = a < 0 !== b < 0 ? [{ t: p.t + (q.t - p.t) * k, out: p.out + (q.out - p.out) * k }] : [];
    return a < 0 ? cross : [p, ...cross];
  });
}
