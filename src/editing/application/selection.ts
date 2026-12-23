import { settledItem } from '../../design/domain/interior/chosen-part';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { ChosenBoard } from './board-selection';
import type { Changes } from './changes';
import type { EditorModel } from './projects/editor-model';
import { chooseInside, type ChosenInside } from './projects/editor-scene';
import type { RoomSelection } from './room-selection';

/** A door that is chosen: its leaf ('bay.row.leaf'), the piece it hangs on and the bay it closes. */
export interface ChosenLeaf { readonly wardrobe: number; readonly bay: number; readonly key: string }

/** What a person is working on, beside the design: never saved, no undo step. What is chosen inside a piece stands with that
 * piece (`ChosenInside`), as undo brings it back with it. */
export interface Selected {
  /** The furniture, or the room around it. */
  readonly viewMode: 'studio' | 'furniture';
  /** How the room is seen while it is worked on. */
  readonly studioView: '2d' | '3d';
  /** An opening or ceiling awaiting a wall chosen on the canvas. */
  readonly pendingStudioAction: string | null;
  /** A piece is chosen: the active one. */
  readonly focusOn: boolean;
  /** A bay of that piece is worked in, not the piece as a whole. */
  readonly deep: boolean;
  /** The size of the piece being slid or typed: the model shows it with its gaps. */
  readonly editingSize: false | 'w' | 'h' | 'd';
  /** The handles of the piece's outline, and their list in the panel, are open. */
  readonly shapeEditing: boolean;
  /** The part of the room that is chosen instead of a piece. */
  readonly room: RoomSelection;
  /** The door chosen by a tap on it. */
  readonly leaf: ChosenLeaf | null;
  /** The shelf board chosen by a tap on it: the opening it belongs to and the edge it lies on. */
  readonly board: ChosenBoard | null;
  /** Fronts on the chosen piece (door-mode.ts): its columns show, and a tap chooses one. */
  readonly placingDoors: boolean;
  /** The column of the piece's front its door is chosen for (door-choices.ts), by its first space; null: the whole piece. */
  readonly doorColumn: string | null;
}

/** Something else to work on: what it names, the rest as it was. */
export interface SelectionChange extends Partial<Selected> {
  /** The piece that is worked on from now on. */
  readonly piece?: number;
  /** What is chosen inside the piece that is worked on. */
  readonly inside?: Partial<ChosenInside>;
}

/** What is selected, for everyone to read. It is changed here and nowhere else. */
export interface Selection extends Selected {
  /** Selects all that `next` names at once; then whoever shows it is told. */
  change(next: SelectionChange): void;
  /** The same, and the furniture is what is worked on from now on, with a piece of it chosen. */
  toFurniture(next?: SelectionChange): void;
}

const AT_FIRST: Selected = {
  viewMode: 'furniture', studioView: '3d', pendingStudioAction: null, focusOn: false, deep: false, editingSize: false,
  shapeEditing: false, room: null, leaf: null, board: null, placingDoors: false, doorColumn: null,
};
const ON_FURNITURE = { viewMode: 'furniture', room: null, pendingStudioAction: null, focusOn: true } as const satisfies Partial<Selected>;

/** Whether something a person chose is still there after an edit, by those who know what holds it. */
export interface StillThere {
  /** A part of the room. */
  inRoom(part: NonNullable<RoomSelection>): boolean;
  /** A shelf board, on the piece built as `design`. */
  built(board: ChosenBoard, design: EditorDesign): boolean;
}

/**
 * The selection of one editor, and its one owner: to select something is one `change`, which writes all that goes together
 * and then tells `changes`. What cannot stay selected beside it, or is no longer there after an edit or an undo, lets go
 * here, before anyone who shows it hears of the change. Inside a piece it stays true to that piece: a bay it has, and in it
 * a fitting that is a thing by itself (chosen-part.ts).
 */
export function createSelection(model: Pick<EditorModel, 'scene' | 'activeCabinet' | 'select'>, changes: Changes,
  { inRoom, built }: StillThere): Selection {
  let now = AT_FIRST;

  function letGo() {
    const { wardrobes, activeWardrobe } = model.scene, piece = model.activeCabinet(), { state, chosen } = piece;
    const bay = Math.min(chosen.bay, state.n - 1);
    /** Whether the bay `at` is in is what is worked in, with no divider or loose board of it chosen. */
    const inBay = (at: { wardrobe: number; bay: number }) => wardrobes.length > 0 && now.focusOn && now.deep
      && at.wardrobe === activeWardrobe && at.bay === bay && !(chosen.divider >= 0);
    // A board stays chosen with the opening it belongs to, which is no thing by itself; a door while no fitting is chosen.
    const board = now.board && now.board.item === chosen.item && inBay(now.board) && built(now.board, state) ? now.board : null;
    const item = settledItem(state.secs[bay]!, chosen.item, !!board);
    chooseInside(piece, { bay, item });
    now = {
      ...now, board,
      studioView: now.viewMode === 'studio' ? now.studioView : '3d',
      shapeEditing: now.shapeEditing && wardrobes.length > 0,
      room: now.room && !now.focusOn && inRoom(now.room) ? now.room : null,
      leaf: now.leaf && item < 0 && inBay(now.leaf) ? now.leaf : null,
    };
  }
  changes.listen(letGo);

  function change({ piece, inside, ...next }: SelectionChange) {
    if (piece !== undefined) model.select(piece);
    if (inside) chooseInside(model.activeCabinet(), inside);
    now = { ...now, ...next };
    changes.tell();
  }
  const selection = { change, toFurniture: (next?: SelectionChange) => { change({ ...next, ...ON_FURNITURE }); } } as Selection;
  // Read only for real, not only by its type: Object.assign on it would pass the type checker.
  for (const name of Object.keys(AT_FIRST) as (keyof Selected)[]) Object.defineProperty(selection, name, { enumerable: true, get: () => now[name] });
  return selection;
}
