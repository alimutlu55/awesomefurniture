import { NOTHING_BESIDE } from './wardrobe/door-room';
import { hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import type { BoardRole } from './boards/cabinet-boards';
import type { Solid } from './fit/solid';
import type { SideRoom } from './wardrobe/hinge-rules';
import type { Studio } from '../../design/domain/studio/studio';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';

/** A piece of furniture where it stands: centre on the floor, height of its base, turn (degrees). Centimetres. */
export interface DrawingPiece {
  readonly id: number; readonly name: string;
  readonly x: number; readonly y: number; readonly z: number; readonly angle: number;
  readonly design: EditorDesign;
  readonly attachedTo?: number;
}

/** What the drawings are made from: the room (if any) and the furniture in it. `maxReach`: the project's, where it
 * was set; it is never drawn, and is no part of what a drawing set is the revision of (the Comfort check reads it). */
export interface DrawingInput { readonly studio?: Studio | undefined; readonly pieces: readonly DrawingPiece[]; readonly maxReach?: number | undefined }

/** What hangs in a piece from the worktop over it, and which of the piece's own boards are cut open for it, by their role. */
export interface LetInBody extends Solid { readonly opens: readonly BoardRole[] }

/** A piece as the drawings place it: its mark, and the wall it stands against with where it starts and ends
 * along that wall's room face (centimetres from the wall's corner `a`, as openings are measured). */
export interface PlacedPiece extends DrawingPiece {
  readonly mark: string;
  readonly wall: string | null;
  readonly lo: number; readonly hi: number;
  /** Its back's distance off the wall face. */
  readonly off: number;
  /** It is off the floor, by its saved height (a wall unit or shelf, a panel beside one): above the cut of a plan, drawn dashed there. */
  readonly raised: boolean;
  /** It hangs on its wall hangers: how the piece stands (piece-stand.ts), never how high it is saved. Make's hangers, the hanger
   * load, the assembly plan and the stand-up check read this; a wardrobe saved a few centimetres up still stands on its plinth. */
  readonly hung: boolean;
  /** A sink or hob standing on a worktop, or a shelf: not a cabinet. */
  readonly fixture: 'sink' | 'hob' | 'shelf' | undefined;
  /** What stands beside its left and right ends as you face it: another piece, a wall (door-room.ts). Its doors' hinges and
   * how far they open are worked out from it. */
  readonly sides: SideRoom;
  /** What another piece has inside it, in its own frame: the bowl of a sink or the body of a hob let into the worktop over
   * it (layout/domain/kitchen/let-in-bodies.ts). The piece is proved with it in it, as with a part of its own. */
  readonly letIn: readonly LetInBody[];
}

/** How a piece stands by its design and the height of its base alone, whatever is around it. */
export function howItStands(design: EditorDesign, y: number): Pick<PlacedPiece, 'raised' | 'hung' | 'fixture'> {
  const fixture = isKitchen(design) ? kitchenUnit(design.unit).fixture : undefined;
  const onItsOwn = fixture !== 'sink' && fixture !== 'hob';
  return { raised: y > .5 && onItsOwn, hung: hangsOnWall(design) && onItsOwn, fixture };
}

/** A piece on the floor with no room and nothing else around it: enough for what only its own boards decide. */
export function standingAlone(design: EditorDesign): PlacedPiece {
  return { id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design, mark: '', wall: null, lo: -design.w / 2, hi: design.w / 2, off: 0,
    ...howItStands(design, 0), sides: { left: NOTHING_BESIDE, right: NOTHING_BESIDE }, letIn: [] };
}
