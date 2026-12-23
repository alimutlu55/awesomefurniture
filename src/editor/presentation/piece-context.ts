import type { EditorState } from '../../editing/application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { furnitureKind } from '../../design/domain/furniture/furniture-traits';
import { pieceForm } from '../../design/domain/kitchen/kitchen-units';
import { createBoardFocus } from '../../furniture/presentation/board-focus';

type ChosenBoard = ReturnType<typeof createBoardFocus>['chosenBoard'];
export interface PieceContextPorts {
  readonly studioCtx: StudioContext;
  readonly selectionState: Parameters<ChosenBoard>[0];
  readonly model: { readonly scene: { readonly activeWardrobe: number } };
  readonly renderState: { readonly buildStamp: number };
}

/** Whose tools the bar holds while a piece is chosen and no front of it is (contextual-actions.js `PART_TOOLS`). */
export function createPieceContext({ studioCtx, selectionState, model, renderState }: PieceContextPorts) {
  requireStudioCtx(studioCtx, 'createPieceContext');
  const { chosenBoard } = createBoardFocus({ studioCtx });

  /** The piece's own: its furniture kind, or what a loose board or an appliance on the worktop offers. */
  function wholePiece(state: EditorState) {
    const form = pieceForm(state);
    return form === 'board' ? 'installation' : form === 'appliance' ? 'fixture' : furnitureKind(state);
  }
  /** A chosen divider's or fitting's, or a shelf board's where the board an opening brings with it is what is chosen; else the piece's. */
  function partContext(state: EditorState) {
    if (state.divider >= 0) return 'divider';
    if (state.item < 0) return wholePiece(state);
    return chosenBoard(selectionState, model.scene.activeWardrobe, state, renderState.buildStamp) ? 'shelf' : 'item';
  }
  return { partContext };
}
