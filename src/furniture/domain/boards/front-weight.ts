import type { Board } from './cabinet-boards';
import type { Front } from '../drawings/fronts';
import type { PlacedPiece } from '../../../layout/domain/room-pieces';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { findDecor, isMirror } from '../../../catalogue/domain/materials/decor-catalog';
import { boardMass, isPane, substrateOf } from '../../../catalogue/domain/materials/substrate';
import { frontStyle } from '../wardrobe/front-styles';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** What a front board is made of and weighs, as Make hangs it (make-hardware.ts): which hinge it takes and how many. */

/** A front board's decor: its own, else the piece's fronts'. */
export const frontDecorOf = (design: PlacedPiece['design'], b: Board) => b.decorId ?? resolveMaterials(design).frontDecorId;
/** A front clamped at its edge, with nothing bored in it: a wardrobe door says so itself (door-fit.ts leafClamped);
 * another front is by its decor, a pane of glass or mirror (substrate.ts isPane). A mirror on a carrier board is bored. */
export const clampedFront = (studioCtx: StudioContext, design: PlacedPiece['design'], f: Front, b: Board) => f.glass ?? isPane(studioCtx, frontDecorOf(design, b));
/** Whether what stands behind a shut front is seen through it: a door of clear, smoked or fluted glass, or a frame round a
 * glass pane (front-style-items.ts `infill`). A mirror hides it, as every board does. */
export function seenThrough(studioCtx: StudioContext, design: PlacedPiece['design'], b: Board): boolean {
  const infill = b.styleKey ? frontStyle(studioCtx, b.styleKey)?.infill : undefined, decor = findDecor(studioCtx, infill ?? frontDecorOf(design, b));
  return b.stock === 'door' && design.doors === 'glass' && !b.decorId || decor?.category === 'glass_mirror' && !isMirror(decor);
}
/** A front board's weight, kilograms (substrate.ts): what its hinges carry. */
export const frontKg = (studioCtx: StudioContext, design: PlacedPiece['design'], b: Board) =>
  boardMass(substrateOf(studioCtx, frontDecorOf(design, b), b.cut.thickness), b.cut.length * b.cut.width * b.cut.thickness);
