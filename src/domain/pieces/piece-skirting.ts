import type { StudioContext } from '../catalog/studio-context';
import { automaticInstallationParts } from '../kitchen/automatic-installation';
import { pieceFeetIn, pieceSidesFrom } from '../make/method-parts';
import { skirtingOf, skirtingUnder, type SkirtingStretch } from '../studio/skirting';
import type { Studio } from '../studio/studio';
import type { EditorDesign } from '../wardrobe/editor-design';
import { skirtingCutProblem, skirtingNotchOf, type SkirtingCut } from '../wardrobe/skirting-cut';
import { wallStripsOf } from '../wardrobe/wall-strips';

/**
 * The room's skirting board (studio/skirting.ts) where a piece of furniture stands in it. Either it is taken off along the
 * piece, or the piece's sides are cut round it (wardrobe/skirting-cut.ts). One reading for the 3D view, which leaves out
 * what is taken off, the choice in Size, what keeps the cut true to the room, and the assembly plan. Centimetres.
 */
export interface SkirtedPiece { readonly x: number; readonly y?: number | undefined; readonly z: number; readonly angle: number; readonly design: EditorDesign }

/** The skirting a piece stands in at its floor, its filler strips with it where `strips`: nothing where it hangs or stands
 * over it. On legs, behind a plinth board or in sight, its sides pass over a skirting no higher than they stand, and only one
 * thick enough to reach the legs is in the way. */
function standsIn(studioCtx: StudioContext, studio: Studio | undefined, piece: SkirtedPiece, strips: boolean): SkirtingStretch[] {
  const skirting = skirtingOf(studio), { design, y = 0 } = piece;
  if (!skirting || y >= skirting.height) return [];
  const { left = 0, right = 0 } = strips ? wallStripsOf(design) : {}, turn = piece.angle * Math.PI / 180, aside = (right - left) / 2;
  const box = { x: piece.x + Math.cos(turn) * aside, z: piece.z - Math.sin(turn) * aside, angle: piece.angle, w: design.w + left + right, d: design.d };
  const over = y + pieceSidesFrom(design) >= skirting.height - 1e-6, clear = over ? pieceFeetIn(studioCtx, design) : 0;
  return skirtingUnder(studio, box).filter(s => s.reach > clear);
}

/** Why the piece's sides cannot be cut round a skirting this high (nothing for any: `height` 0), and what helps; null when
 * they can. */
export const cutRoundProblem = (design: EditorDesign, cut: SkirtingCut = { height: 0, reach: 0 }): string | null =>
  pieceSidesFrom(design) > 0 ? 'It stands on legs, which would stand in the skirting. Take the skirting off behind it.' : skirtingCutProblem(design, cut);

/** What cutting the sides round the skirting behind the piece comes to: the cut, or why it cannot be made and what helps.
 * Nothing where the piece stands in no skirting behind it: then there is nothing to choose. */
export function skirtingToCut(studioCtx: StudioContext, studio: Studio | undefined, piece: SkirtedPiece): { readonly cut: SkirtingCut; readonly problem?: undefined } | { readonly cut?: undefined; readonly problem: string } | undefined {
  const met = standsIn(studioCtx, studio, piece, false), behind = met.filter(s => s.side === 'back');
  if (!behind.length) return undefined;
  const cut = { height: skirtingOf(studio)!.height, reach: Math.max(...behind.map(s => s.reach)) }, beside = met.find(s => s.side !== 'back');
  const problem = cutRoundProblem(piece.design, cut) ?? (beside && `Its ${beside.side ?? 'other'} side stands against a wall with a skirting all along it. Take the skirting off, or leave room there for a filler strip.`);
  return problem ? { problem } : { cut };
}

/** The skirting taken off for the piece, from edge to edge of it and its filler strips, at every wall it stands in; none
 * where its sides are cut round it. */
export const skirtingTakenOff = (studioCtx: StudioContext, studio: Studio | undefined, piece: SkirtedPiece): SkirtingStretch[] =>
  skirtingNotchOf(piece.design) ? [] : standsIn(studioCtx, studio, piece, true);

/** The sides of a piece cut round the skirting where a filler strip's foot stands in the skirting of the wall it closes to:
 * the strip is cut round it on site, as it is cut to the wall. */
export const stripsOnSkirting = (studioCtx: StudioContext, studio: Studio | undefined, piece: SkirtedPiece): ('left' | 'right')[] =>
  skirtingNotchOf(piece.design) ? standsIn(studioCtx, studio, piece, true).flatMap(s => s.side === 'left' || s.side === 'right' ? [s.side] : []) : [];

/** What the assembly plan of a piece in its room says of the skirting: what is taken off for it, and the strips cut round it. */
export const skirtingInPlan = (studioCtx: StudioContext, studio: Studio | undefined, piece: SkirtedPiece) => ({ skirting: skirtingTakenOff(studioCtx, studio, piece), stripsCut: stripsOnSkirting(studioCtx, studio, piece) });

/** Every stretch of the room's skirting taken off for the furniture in it: for each piece, and for the end panels a run of
 * kitchen units brings with it, which stand on the floor. */
export function roomSkirtingTakenOff(studioCtx: StudioContext, studio: Studio | undefined, cabinets: readonly (Omit<SkirtedPiece, 'design'> & { readonly id: number; readonly state: EditorDesign })[]): SkirtingStretch[] {
  if (!skirtingOf(studio)) return [];
  return [...cabinets, ...automaticInstallationParts(studioCtx, cabinets)].flatMap(({ x, y, z, angle, state }) => skirtingTakenOff(studioCtx, studio, { x, y, z, angle, design: state }));
}
