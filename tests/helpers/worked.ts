import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { chooseInside, nothingChosen, type ChosenInside, type WorkedPiece } from '../../src/editing/application/projects/editor-scene';

/** A piece that stands in no scene: its design, and what is chosen in it. */
export const pieceOf = (state: EditorDesign, chosen: Partial<ChosenInside> = {}): WorkedPiece => ({ state, chosen: { ...nothingChosen(), ...chosen } });

/** The same for the commands, with its design as it is each time they ask for it. */
export function worked(design: () => EditorDesign, chosen: Partial<ChosenInside> = {}): () => WorkedPiece {
  const piece: WorkedPiece = { get state() { return design(); }, chosen: { ...nothingChosen(), ...chosen } };
  return () => piece;
}

/** What a group of commands reads and writes of the piece it works on. */
export const choosing = (piece: WorkedPiece) => ({ getDesign: () => piece.state, chosen: () => piece.chosen, choose: (change: Partial<ChosenInside>) => chooseInside(piece, change) });
