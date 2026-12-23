import { type BuiltInStudioId, createStudio, DEFAULT_STARTING_ROOM } from '../../../design/domain/studio/studio-templates';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { Studio } from '../../../design/domain/studio/studio';

/** What is chosen inside a piece while it is worked on: a bay, and in it a fitting (its place in `secs`), a loose board (its
 * place in `dividers`) or an open space; -1 and null: none of them. It is never saved and builds nothing. */
export interface ChosenInside {
  readonly bay: number; readonly item: number; readonly divider: number;
  readonly space: { readonly i: number; readonly x: number; readonly y: number } | null;
}
export const nothingChosen = (): ChosenInside => ({ bay: 0, item: -1, divider: -1, space: null });
/** The same bay, with nothing chosen in it. */
export const bayAlone = ({ bay }: Pick<ChosenInside, 'bay'>): ChosenInside => ({ ...nothingChosen(), bay });
/** A piece as it is worked on: its design, where it stands, and what is chosen in it now. */
export interface EditorCabinet {
  id: number; name: string; x: number; y: number; z: number; angle: number; state: EditorDesign; chosen: ChosenInside;
}
/** What the commands of one piece work on. */
export type WorkedPiece = Pick<EditorCabinet, 'state' | 'chosen'>;
/** Chooses inside a piece: what `change` names, the rest as it was. */
export function chooseInside(piece: Pick<EditorCabinet, 'chosen'>, change: Partial<ChosenInside>): void {
  piece.chosen = { ...piece.chosen, ...change };
}
export interface EditorScene {
  wardrobes: EditorCabinet[]; activeWardrobe: number; nextWardrobeId: number;
  /** The room around the wardrobes. Absent: an open floor. */
  studio?: Studio | undefined;
  /** The project's max reach height (cm), shared by every wardrobe and cabinet in it. Absent: not set. */
  maxReach?: number | undefined;
}

/** A new design, and what Reset returns to: a furnished-free room, no wardrobe, so the user picks the furniture to add.
 * `room`: the business's starting room (B81), the bedroom when it names none. */
export function startingScene(room: BuiltInStudioId = DEFAULT_STARTING_ROOM): EditorScene {
 return {wardrobes:[],activeWardrobe:0,nextWardrobeId:1,studio:createStudio(room)};
}
