import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { WorkedPiece } from '../../editing/application/projects/editor-scene';
import { furnitureKind } from '../../design/domain/furniture/furniture-traits';
import { pieceForm } from '../../design/domain/kitchen/kitchen-units';
import type { Selection } from '../../editing/application/selection';

export interface PieceContextPorts { readonly selectionState: Pick<Selection, 'board'> }

/** Whose tools the bar holds while a piece is chosen and no front of it is (contextual-actions.js `PART_TOOLS`). */
export function createPieceContext({ selectionState }: PieceContextPorts) {
  /** The piece's own: its furniture kind, or what a loose board or an appliance on the worktop offers. */
  function wholePiece(state: EditorDesign) {
    const form = pieceForm(state);
    return form === 'board' ? 'installation' : form === 'appliance' ? 'fixture' : furnitureKind(state);
  }
  /** A chosen divider's or fitting's, or a shelf board's where the board an opening brings with it is what is chosen; else the piece's. */
  function partContext(piece: WorkedPiece) {
    if (piece.chosen.divider >= 0) return 'divider';
    if (piece.chosen.item < 0) return wholePiece(piece.state);
    return selectionState.board ? 'shelf' : 'item';
  }
  return { partContext };
}
