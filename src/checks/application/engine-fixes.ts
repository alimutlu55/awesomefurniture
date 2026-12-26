import type { SlidingFronts } from '../../design/domain/wardrobe/front-settings';
import type { FixAction, PlacedAt } from '../domain/rules/engine-rules';
import type { Construction } from '../../design/domain/make/make-construction';
import type { PieceDesignCommands } from '../../furniture/application/commands/piece-design-commands';
import { bayAlone, type EditorScene } from '../../editing/application/projects/editor-scene';

/**
 * Applies a finding's fix with the editor's own commands, so a fix is exactly what a person could do by hand: one undo
 * step, the same checks, the same messages. The ports are the commands the presentation already has.
 */
export interface FixPorts {
  readonly scene: () => EditorScene;
  /** Makes the piece the active one and selects it, as tapping it does. */
  readonly select: (piece: number) => void;
  /** Splits the active piece's selected bay in two, or in `parts` equal bays, each with its layout (bay-split-commands.ts). */
  readonly splitSelectedBay: (parts?: number) => void;
  /** Cuts the shelves of a bay from a thicker board (make-commands.ts); false, with the reason said, where none does. */
  readonly thickerShelves: (piece: number, bay: number) => boolean;
  /** Cuts the active piece's top this thick, as Legs & top does (top-commands.ts); false, with the reason said, where it cannot be. */
  readonly topThickness?: (mm: number) => boolean;
  readonly setConstruction: (piece: number, change: Partial<Construction>) => void;
  /** On the active piece (select first): bay widths, sliding doors, a fitting raised (sliding-commands.ts). */
  readonly setBayWidths: (widths: readonly number[]) => boolean;
  readonly setSliding: (change: SlidingFronts) => boolean;
  readonly raiseItem: (bay: number, item: number, by: number) => boolean;
  /** Resizes the active piece as the size fields do. */
  readonly resize?: (axis: 'w' | 'h' | 'd', value: number) => boolean;
  /** On the active piece: what the Comfort check's buttons run (comfort-commands.ts, bay-floor-commands.ts), and how high it
   * hangs over the floor. */
  readonly comfort?: Pick<PieceDesignCommands, 'lowerFittings' | 'toPullDownRail' | 'setBayFloor'> & { readonly hangAt: (y: number) => boolean };
  /** Puts a filler strip on the active piece (wall-strip-commands.ts); false, with the reason said, where it cannot go on. */
  readonly setWallStrip?: (side: 'left' | 'right', width: number) => boolean;
  /** Hangs a door of the active piece on this side (doors/application/commands/front-commands.ts); false where it hangs with its fitting. */
  readonly hangDoor?: (leaf: string, side: 'left' | 'right') => boolean;
  /** Makes the piece, or the whole kitchen it is part of, `to` cm high (height-fit.ts). */
  readonly fitHeight?: (piece: number, to: number) => boolean;
  /** Stands pieces at other places on the floor, together (cabinet-piece-commands.ts movePieces); false, with the reason said, where one cannot. */
  readonly movePieces?: (to: readonly PlacedAt[]) => boolean;
  /** A sink or hob off its worktop: onto the nearest one, or given a cabinet of its own (worktop-commands.ts). */
  readonly moveOntoWorktop?: (piece: number) => boolean;
  readonly putCabinetUnder?: (piece: number) => boolean;
  /** Fits the active piece between its walls (fill-commands.ts); false, with the reason said, where it cannot be. */
  readonly fitBetweenWalls?: () => boolean;
  /** A hood centred over its hob (hood-commands.ts). */
  readonly centreOverHob?: (piece: number) => boolean;
}

/** Applies `action`; false when its piece or bay no longer exists (the design changed since the finding). */
export function applyFix(action: FixAction, ports: FixPorts): boolean {
  const piece = ports.scene().wardrobes.find(w => w.id === action.piece);
  if (!piece) return false;
  switch (action.kind) {
    case 'select-piece':
      ports.select(piece.id);
      return true;
    case 'split-bay':
      if (action.bay < 0 || action.bay >= piece.state.n) return false;
      ports.select(piece.id);
      piece.chosen = bayAlone(action);
      ports.splitSelectedBay(action.parts);
      return true;
    case 'thicker-shelves':
      if (action.bay < 0 || action.bay >= piece.state.n) return false;
      ports.select(piece.id);
      ports.thickerShelves(piece.id, action.bay);
      return true;
    case 'thicker-top':
      ports.select(piece.id);
      return ports.topThickness?.(action.thicknessMm) ?? false;
    case 'set-construction':
      ports.setConstruction(piece.id, action.construction);
      return true;
    case 'set-bay-widths':
      if (action.widths.length !== piece.state.n) return false;
      ports.select(piece.id);
      return ports.setBayWidths(action.widths);
    case 'set-sliding':
      ports.select(piece.id);
      return ports.setSliding(action.sliding);
    case 'raise-item':
      if (!piece.state.secs[action.bay]?.[action.item]) return false;
      ports.select(piece.id);
      return ports.raiseItem(action.bay, action.item, action.by);
    case 'set-size':
      ports.select(piece.id);
      return ports.resize?.(action.axis, action.value) ?? false;
    case 'lower-fitting':
      if (action.items.some(item => !piece.state.secs[action.bay]?.[item])) return false;
      ports.select(piece.id);
      return ports.comfort?.lowerFittings(action.bay, action.items, action.top) ?? false;
    case 'pull-down-rail':
      if (!piece.state.secs[action.bay]?.[action.item]) return false;
      ports.select(piece.id);
      return ports.comfort?.toPullDownRail(action.bay, action.item, action.reach) ?? false;
    case 'hang-at':
      ports.select(piece.id);
      return ports.comfort?.hangAt(action.y) ?? false;
    case 'bay-floor':
      ports.select(piece.id);
      return ports.comfort?.setBayFloor(action.bay, true) ?? false;
    case 'wall-strip':
      ports.select(piece.id);
      return ports.setWallStrip?.(action.side, action.width) ?? false;
    case 'hang-door':
      ports.select(piece.id);
      return ports.hangDoor?.(action.leaf, action.side) ?? false;
    case 'fit-height':
      ports.select(piece.id);
      return ports.fitHeight?.(piece.id, action.to) ?? false;
    case 'move-pieces':
      if (action.to.some(at => !ports.scene().wardrobes.some(w => w.id === at.piece))) return false;
      ports.select(piece.id);
      return ports.movePieces?.(action.to) ?? false;
    case 'onto-worktop':
      ports.select(piece.id);
      return ports.moveOntoWorktop?.(piece.id) ?? false;
    case 'cabinet-under':
      ports.select(piece.id);
      return ports.putCabinetUnder?.(piece.id) ?? false;
    case 'fit-between-walls':
      ports.select(piece.id);
      ports.fitBetweenWalls?.();
      return true;
    case 'over-hob':
      ports.select(piece.id);
      return ports.centreOverHob?.(piece.id) ?? false;
  }
}
