import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { automaticInstallationParts } from '../kitchen/automatic-installation';
import { pieceFeetIn, pieceSidesFrom } from '../../../furniture/domain/make/method-parts';
import { skirtingOf, skirtingUnder, type SkirtingStretch } from '../../../room/domain/skirting';
import type { Studio } from '../../../design/domain/studio/studio';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { wallStripsOf } from '../../../furniture/domain/wardrobe/wall-strips';

/**
 * The room's skirting board (studio/skirting.ts) where a piece of furniture stands in it: it is taken off along the piece.
 * One reading for the 3D view, which leaves out what is taken off, and the assembly plan. Centimetres.
 */
export interface SkirtedPiece { readonly x: number; readonly y?: number | undefined; readonly z: number; readonly angle: number; readonly design: EditorDesign }

/** The skirting taken off for the piece, from edge to edge of it and its filler strips, at every wall it stands in: nothing
 * where it hangs or stands over it. On legs, behind a plinth board or in sight, its sides pass over a skirting no higher than
 * they stand, and only one thick enough to reach the legs is in the way. */
export function skirtingTakenOff(studioCtx: StudioContext, studio: Studio | undefined, piece: SkirtedPiece): SkirtingStretch[] {
  const skirting = skirtingOf(studio), { design, y = 0 } = piece;
  if (!skirting || y >= skirting.height) return [];
  const { left = 0, right = 0 } = wallStripsOf(design), turn = piece.angle * Math.PI / 180, aside = (right - left) / 2;
  const box = { x: piece.x + Math.cos(turn) * aside, z: piece.z - Math.sin(turn) * aside, angle: piece.angle, w: design.w + left + right, d: design.d };
  const over = y + pieceSidesFrom(design) >= skirting.height - 1e-6, clear = over ? pieceFeetIn(studioCtx, design) : 0;
  return skirtingUnder(studio, box).filter(s => s.reach > clear);
}

/** Every stretch of the room's skirting taken off for the furniture in it: for each piece, and for the end panels a run of
 * kitchen units brings with it, which stand on the floor. */
export function roomSkirtingTakenOff(studioCtx: StudioContext, studio: Studio | undefined, cabinets: readonly (Omit<SkirtedPiece, 'design'> & { readonly id: number; readonly state: EditorDesign })[]): SkirtingStretch[] {
  if (!skirtingOf(studio)) return [];
  return [...cabinets, ...automaticInstallationParts(studioCtx, cabinets)].flatMap(({ x, y, z, angle, state }) => skirtingTakenOff(studioCtx, studio, { x, y, z, angle, design: state }));
}
