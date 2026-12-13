import { interiorOf, type Rect } from '../../domain/interior/interior';
import { shelfBoardAt, shelfBoardsOf, type ShelfBoardRef } from '../../domain/interior/shelf-boards';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { holdsShelves, itemShelves, shelfSpansOf } from '../../domain/kitchen/cupboard-shelves';
import { wardrobeShelfThickness } from '../../domain/wardrobe/carcass';

/**
 * A shelf board an opening brings with it, chosen as the board it is: a tap on the board over a room of folded clothes
 * chooses the board, not the room. Nothing is saved: the chosen board is the room's fitting (the design's `item`) and
 * which of its edges the board lies on, kept in the editor's selection state while that fitting stays chosen. The board
 * is dragged as that edge (edge-resize.ts) and taken out by `removeShelfBoard` (domain/interior/shelf-boards.ts).
 */
/** A shelf of a Shelves fitting (cupboard-shelves.ts), chosen as the board it is: its fitting and its place among the
 * fitting's shelves, lowest first. It has no edge: it is dragged and taken out as a shelf of its own. */
export interface ShelfItemRef { readonly bay: number; readonly item: number; readonly shelf: number; readonly edge?: undefined }
export type ChosenBoard = (ShelfBoardRef & { readonly shelf?: undefined } | ShelfItemRef) & { readonly wardrobe: number };
type Selection = { board: ChosenBoard | null; focusOn: boolean; deep: boolean };
type State = EditorDesign & { sel: number; item: number; divider: number; space: { i: number; x: number; y: number } | null };
/** The board as built, in the piece's frame: x from its middle, y from its bottom. */
export type BoardFocus = (ShelfBoardRef & { readonly shelf?: undefined } | ShelfItemRef) & Rect;

/** Bay `bay`'s left inside face, from the middle of the piece. */
export function bayLeft(state: State, bay: number): number {
  const stock = wardrobePanelThickness(state), widths: number[] = createWardrobeGeometry(() => state).widths();
  return -state.w / 2 + stock + widths.slice(0, bay).reduce((a, b) => a + b + stock, 0);
}

/** Within how far of a Shelves fitting's shelf a tap chooses it, centimetres. */
const SHELF_REACH = 2.5;
/** The shelves of bay `bay`'s Shelves fittings as built, x from the bay's left inside face. */
function shelfItems(state: State, bay: number): (ShelfItemRef & Rect)[] {
  const widths: number[] = createWardrobeGeometry(() => state).widths(), t = wardrobeShelfThickness(state) / 2;
  if (!(state.secs[bay] ?? []).some(it => holdsShelves(it.k))) return [];
  const spans = shelfSpansOf(state)[bay] ?? [];
  return (state.secs[bay] ?? []).flatMap((it, item) => {
    const span = spans[item];
    return span ? itemShelves(it, span.y0, span.from, span.to).map((s, shelf) => ({ bay, item, shelf, x0: 0, x1: widths[bay] ?? 0, y0: s.y - t, y1: s.y + t })) : [];
  });
}
/** The shelf board of an opening, or the shelf of a Shelves fitting, under a point on the piece's front (the piece's
 * frame), if one is within reach. */
export function boardUnder(state: State, bay: number, point: { x: number; y: number }): ShelfBoardRef | ShelfItemRef | null {
  return boardsUnder(state, bay)(point);
}
/** `boardUnder` for bay `bay` as the piece is now, with its boards read once: for asking at many points (picking). */
export function boardsUnder(state: State, bay: number): (point: { x: number; y: number }) => ShelfBoardRef | ShelfItemRef | null {
  const shelves = shelfItems(state, bay), left = bayLeft(state, bay), built = interiorOf(state)[bay];
  return point => {
    const shelf = shelves.filter(s => Math.abs((s.y0 + s.y1) / 2 - point.y) <= SHELF_REACH + (s.y1 - s.y0) / 2)
      .sort((a, b) => Math.abs((a.y0 + a.y1) / 2 - point.y) - Math.abs((b.y0 + b.y1) / 2 - point.y))[0];
    if (shelf) return { bay: shelf.bay, item: shelf.item, shelf: shelf.shelf };
    return shelfBoardAt(state, bay, point.x - left, point.y, built);
  };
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
/** The chosen shelf board as built, while it stays chosen (`boardHeld`) and is still built there. `stamp` changes whenever the piece is rebuilt (the read is kept until
 * then, as this is asked every frame). */
export function chosenBoard(selectionState: Selection, wardrobe: number, state: State, stamp: unknown): BoardFocus | null {
  const board = boardHeld(selectionState, wardrobe, state);
  if (!board) return null;
  const kept = seen.get(selectionState);
  if (kept && kept.board === board && kept.state === state && kept.stamp === stamp) return kept.value;
  const left = bayLeft(state, board.bay);
  let value: BoardFocus | null;
  if (board.shelf !== undefined) {
    const built = shelfItems(state, board.bay).find(s => s.item === board.item && s.shelf === board.shelf);
    value = built ? { bay: board.bay, item: board.item, shelf: board.shelf, x0: left + built.x0, x1: left + built.x1, y0: built.y0, y1: built.y1 } : null;
  } else {
    const [built] = shelfBoardsOf(interiorOf(state)[board.bay], board as ShelfBoardRef);
    value = built ? { bay: board.bay, item: board.item, edge: board.edge, x0: left + built.x0, x1: left + built.x1, y0: built.y0, y1: built.y1 } : null;
  }
  seen.set(selectionState, { board, state, stamp, value });
  return value;
}
