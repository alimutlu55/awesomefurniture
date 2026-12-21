import type { Board } from '../drawings/cabinet-boards';
import type { Front } from '../drawings/fronts';
import type { PlacedPiece } from '../drawings/room-pieces';
import { resolveMaterials } from '../materials/configured-materials';
import { boardMass, isPane, substrateOf } from '../materials/substrate';

import type { StudioContext } from '../catalog/studio-context';
/** What a front board is made of and weighs, as Make hangs it (make-hardware.ts): which hinge it takes and how many. */

/** A front board's decor: its own, else the piece's fronts'. */
export const frontDecorOf = (design: PlacedPiece['design'], b: Board) => b.decorId ?? resolveMaterials(design).frontDecorId;
/** A front clamped at its edge, with nothing bored in it: a wardrobe door says so itself (door-layout.ts leafClamped);
 * another front is by its decor, a pane of glass or mirror (substrate.ts isPane). A mirror on a carrier board is bored. */
export const clampedFront = (studioCtx: StudioContext, design: PlacedPiece['design'], f: Front, b: Board) => f.glass ?? isPane(studioCtx, frontDecorOf(design, b));
/** A front board's weight, kilograms (substrate.ts): what its hinges carry. */
export const frontKg = (studioCtx: StudioContext, design: PlacedPiece['design'], b: Board) =>
  boardMass(substrateOf(studioCtx, frontDecorOf(design, b), b.cut.thickness), b.cut.length * b.cut.width * b.cut.thickness);
