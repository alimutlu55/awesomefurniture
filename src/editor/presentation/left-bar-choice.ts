import { usableTools } from '../../layout/domain/pieces/contextual-actions.js';
import { WORKSHOP } from '../../layout/domain/pieces/left-bar-sections';
import type { Selection } from '../../editing/application/selection';
import { parseLeafKey } from '../../furniture/domain/wardrobe/front-styles';
import type { EditorModel } from '../../editing/application/projects/editor-model';

/** What is chosen, as the left bar asks for it. */
export interface Choice {
  /** Told apart from any other choice; null: nothing is chosen, and a change goes to the whole design. */
  readonly key: string | null;
  /** What it is: the same kind has the same panels. */
  readonly kind: string;
  /** The tools it can use now. */
  readonly tools: readonly string[];
  /** The chosen piece is shown taken apart (Make). */
  readonly making: boolean;
  /** Its first section opens by itself: Add furniture with nothing chosen. Not for the room as a whole, not while a board is
   * being placed, and not for a sliding door, whose Fronts are its piece's: to open them is to let go of the door. */
  readonly opens: boolean;
}

export interface LeftBarChoicePorts {
  readonly model: Pick<EditorModel, 'scene' | 'activeCabinet'>;
  readonly selectionState: Selection;
  /** The selection by its name among the tools (contextual-actions.js). */
  selection(): string;
  /** The piece's own name there, whatever of it is chosen. */
  wholePiece(): string;
  /** What a selection can do now. */
  capabilities(selection: string): object | undefined;
  allowed(tool: string): boolean;
  /** The pieces picked with Select; null while it is off. */
  several(): readonly number[] | null;
}

/** The names a selection has with nothing chosen: the furniture, however much of it there is, and the room. */
const NOTHING: Readonly<Record<string, string>> = { none: 'all', all: 'all', run: 'all', studio: 'studio' };

/** What the left bar's sections are about: the chosen part, or the design with nothing chosen in it. */
export function createLeftBarChoice({ model, selectionState, selection, wholePiece, capabilities, allowed, several }: LeftBarChoicePorts) {
  const toolsOf = (name: string) => usableTools(name, capabilities(name), allowed);
  /** What a tap in the room changes: the piece, the place in it, the part of the room. */
  function key(name: string): string {
    const { room, leaf, board, deep } = selectionState;
    if (room) return `${room.kind} ${room.id}`;
    const { id, chosen: { bay, item, divider, space } } = model.activeCabinet();
    return JSON.stringify([name, id, several(), deep, bay, item, divider, space, leaf?.key, board]);
  }
  return {
    now(): Choice {
      // While a board is placed for a door, or the piece is taken apart, it is still the piece that is worked on.
      const name = selection(), making = name === 'make', about = making || name === 'placing' ? wholePiece() : name, nothing = NOTHING[about];
      if (nothing) {
        const workshop = selectionState.viewMode === 'studio' ? [] : [WORKSHOP];
        return { key: null, kind: nothing, tools: [...toolsOf(about), ...workshop], making, opens: nothing === 'all' };
      }
      // Nothing can be changed on several pieces until one is picked.
      const { leaf } = selectionState, picked = several(), tools = picked && !picked.length ? [] : toolsOf(about);
      // Furniture is added with nothing chosen; what is chosen has only its own sections.
      return { key: key(about), kind: about, tools: selectionState.viewMode === 'studio' ? tools : tools.filter(tool => tool !== 'new'), making, opens: name !== 'placing' && !(leaf && !parseLeafKey(leaf.key)) };
    },
  };
}
