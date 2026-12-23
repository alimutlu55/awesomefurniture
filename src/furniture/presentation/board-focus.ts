import { interiorOf, type Rect } from '../domain/interior/interior';
import type { ChosenBoard } from '../../editing/application/board-selection';
import { shelfBoardAt, shelfBoardsOf, type ShelfBoardRef } from '../domain/interior/shelf-boards';
import { createWardrobeGeometry } from '../domain/geometry/wardrobe-geometry.js';
import { wardrobePanelThickness } from '../domain/wardrobe/carcass';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/**
 * A shelf board an opening brings with it, chosen as the board it is: a tap on the board over a room of folded clothes
 * chooses the board, not the room. Nothing is saved: the chosen board is the room's fitting (the design's `item`) and
 * which of its edges the board lies on, kept in the editor's selection state while that fitting stays chosen. The board
 * is dragged as that edge (edge-resize.ts) and taken out by `removeShelfBoard` (furniture/domain/interior/shelf-boards.ts).
 */
type Selection = { board: ChosenBoard | null; focusOn: boolean; deep: boolean };
type State = EditorDesign & { sel: number; item: number; divider: number; space: { i: number; x: number; y: number } | null };
/** The board as built, in the piece's frame: x from its middle, y from its bottom. */
export type BoardFocus = ShelfBoardRef & Rect;

/** The board chosen and found under the pointer, under the studio's items. */
export function createBoardFocus({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createBoardFocus');

  /** Bay `bay`'s left inside face, from the middle of the piece. */
  function bayLeft(state: State, bay: number): number {
    const stock = wardrobePanelThickness(studioCtx, state), widths: number[] = createWardrobeGeometry(studioCtx, () => state).widths();
    return -state.w / 2 + stock + widths.slice(0, bay).reduce((a, b) => a + b + stock, 0);
  }

  /** The shelf board of an opening under a point on the piece's front (the piece's frame), if one is within reach. */
  function boardUnder(state: State, bay: number, point: { x: number; y: number }): ShelfBoardRef | null {
    return boardsUnder(state, bay)(point);
  }
  /** `boardUnder` for bay `bay` as the piece is now, with its boards read once: for asking at many points (picking). */
  function boardsUnder(state: State, bay: number): (point: { x: number; y: number }) => ShelfBoardRef | null {
    const left = bayLeft(state, bay), built = interiorOf(studioCtx, state)[bay];
    return point => shelfBoardAt(studioCtx, state, bay, point.x - left, point.y, built);
  }
  /** The chosen shelf board as built, while it stays chosen (`boardHeld`) and is still built there. `stamp` changes whenever the piece is rebuilt (the read is kept until
   * then, as this is asked every frame). */
  function chosenBoard(selectionState: Selection, wardrobe: number, state: State, stamp: unknown): BoardFocus | null {
    const board = boardHeld(selectionState, wardrobe, state);
    if (!board) return null;
    const kept = seen.get(selectionState);
    if (kept && kept.board === board && kept.state === state && kept.stamp === stamp) return kept.value;
    const left = bayLeft(state, board.bay);
    const [built] = shelfBoardsOf(interiorOf(studioCtx, state)[board.bay], board);
    const value: BoardFocus | null = built ? { bay: board.bay, item: board.item, edge: board.edge, x0: left + built.x0, x1: left + built.x1, y0: built.y0, y1: built.y1 } : null;
    seen.set(selectionState, { board, state, stamp, value });
    return value;
  }
  return { bayLeft, boardUnder, boardsUnder, chosenBoard };
}

/** Whether a shelf board is the thing chosen: its piece is focused and its opening is the chosen fitting. Anything else
 * chosen since lets it go. */
export function boardHeld(selectionState: Selection, wardrobe: number, state: Pick<State, 'sel' | 'item' | 'divider'>): ChosenBoard | null {
  const board = selectionState.board;
  if (!board) return null;
  if (selectionState.focusOn && selectionState.deep && board.wardrobe === wardrobe && state.sel === board.bay && state.item === board.item && !(state.divider >= 0)) return board;
  selectionState.board = null;
  return null;
}

const seen = new WeakMap<object, { board: ChosenBoard; state: State; stamp: unknown; value: BoardFocus | null }>();
