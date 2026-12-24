import { usableTools } from '../../layout/domain/pieces/contextual-actions.js';
import { WORKSHOP, type SectionId } from '../../layout/domain/pieces/left-bar-sections';
import type { Selection } from '../../editing/application/selection';
import type { EditorModel } from '../../editing/application/projects/editor-model';

/** What is chosen, as the left bar asks for it. */
export interface Choice {
  /** Told apart from any other choice; null: nothing is chosen. */
  readonly key: string | null;
  /** What it is: the same kind has the same panels. */
  readonly kind: string;
  /** The tools it can use now. */
  readonly tools: readonly string[];
  /** Where a person starts with nothing chosen. */
  readonly home: SectionId;
  /** The piece that is chosen as a whole, by its id; undefined: a part of one, a part of the room, several, or nothing. */
  readonly whole: number | undefined;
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
  /** The pieces picked with Select several; null while it is off. */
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
      // While a board is placed for a door its piece is worked on; Select several has chosen nothing until a piece is picked.
      const name = selection(), picked = several(), about = name === 'placing' ? wholePiece() : name === 'several' && !picked?.length ? 'all' : name;
      const nothing = NOTHING[about], home = selectionState.viewMode === 'studio' ? 'room' : 'add';
      const whole = !nothing && !selectionState.room && !picked && about === wholePiece() ? model.activeCabinet().id : undefined;
      return { key: nothing ? null : key(about), kind: nothing ?? about, tools: [...toolsOf(about), ...(selectionState.viewMode === 'studio' ? [] : [WORKSHOP])], home, whole };
    },
    /** The tools there are for every piece at once: with several pieces, nothing chosen and none picked one by one. */
    all: (): readonly string[] => model.scene.wardrobes.length > 1 && selectionState.viewMode !== 'studio' && !several() ? toolsOf('all') : [],
    /** The tools of the piece as a whole: the chosen one's, or, with nothing chosen, the only one's there is. */
    piece(): readonly string[] {
      const { wardrobes } = model.scene;
      return wardrobes.length && (selectionState.focusOn || wardrobes.length === 1) ? toolsOf(wholePiece()) : [];
    },
  };
}
