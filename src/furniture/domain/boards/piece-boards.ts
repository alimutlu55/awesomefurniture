import type { PlacedPiece } from '../placed-piece';
import { cornerFaceWidths } from './corner-widths';
import { derivedFor } from '../../../kit/domain/drawings/derive-once';
import { cabinetBoards, type MountedBoard } from './cabinet-boards';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** The boards of a piece, as cut: a cabinet's carcass, shelves and fronts; a wall shelf's one board; nothing for a sink
 * or hob (they are bought). Centimetres, from the piece's left face, bottom and back. */
export function pieceBoards(studioCtx: StudioContext, p: PlacedPiece, pieces?: readonly PlacedPiece[]): MountedBoard[] {
  if (p.fixture === 'sink' || p.fixture === 'hob') return [];
  // Once in a pass over the scene (derive-once.ts): the list is shared there, so it is never changed in place.
  return pieces ? derivedFor('boards', p, pieces, () => cabinetBoards(studioCtx, p.design, cornerFaceWidths(studioCtx, p, pieces))) : cabinetBoards(studioCtx, p.design, cornerFaceWidths(studioCtx, p, [p]));
}
