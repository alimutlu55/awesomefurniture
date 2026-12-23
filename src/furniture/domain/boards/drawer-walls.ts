import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { placePieces } from '../../../layout/domain/room-pieces';
import { pieceBoards } from '../../../documents/domain/unit-detail';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { hasDrawers } from '../../../catalogue/domain/make/board-values';
import { drawerBoxes } from './drawer-box';
import { drawerBoxMethod } from './drawer-box-corners';

/** The thicknesses of the walls of the piece's drawer boxes, as Make cuts them. */
export function drawerWallsMm(studioCtx: StudioContext, design: EditorDesign): readonly number[] {
  if (!hasDrawers(design)) return [];
  const [piece] = placePieces(studioCtx, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] });
  const boxes = drawerBoxes(studioCtx, piece!, pieceBoards(studioCtx, piece!, [piece!]));
  return [...new Set(boxes.filter(b => b.name === 'Box side').map(b => Number((b.cut.thickness * 10).toFixed(2))))];
}

/** The piece's drawer boxes: how thick their walls are, the board they are cut from, and how they are put together. */
export function drawerBoxesOf(studioCtx: StudioContext, design: EditorDesign): { readonly wallsMm: readonly number[]; readonly board: string; readonly built: string } {
  const { drawerDecorId, carcassDecorId } = resolveMaterials(design);
  return { wallsMm: drawerWallsMm(studioCtx, design), board: drawerDecorId ?? carcassDecorId, built: drawerBoxMethod(design) };
}
