import type { FixAction } from '../../domain/engine/rules/engine-rules';
import type { Construction } from '../../domain/make/make-construction';
import type { SlidingFronts } from '../../domain/wardrobe/front-styles';
import type { EditorScene } from '../projects/editor-scene';

/**
 * Applies a finding's fix with the editor's own commands, so a fix is exactly what a person could do by hand: one undo
 * step, the same checks, the same messages. The ports are the commands the presentation already has.
 */
export interface FixPorts {
  readonly scene: () => EditorScene;
  /** Makes the piece the active one and selects it, as tapping it does. */
  readonly select: (piece: number) => void;
  /** Splits the active piece's selected bay in two, keeping its layout on both sides (bay-split-commands.ts). */
  readonly splitSelectedBay: () => void;
  /** Cuts the shelves of a bay from a thicker board (make-commands.ts); false, with the reason said, where none does. */
  readonly thickerShelves: (piece: number, bay: number) => boolean;
  readonly setConstruction: (piece: number, change: Partial<Construction>) => void;
  /** On the active piece (select first): bay widths, sliding doors, a fitting raised (sliding-commands.ts). */
  readonly setBayWidths: (widths: readonly number[]) => boolean;
  readonly setSliding: (change: SlidingFronts) => boolean;
  readonly raiseItem: (bay: number, item: number, by: number) => boolean;
  /** Resizes the active piece as the size fields do. */
  readonly resize?: (axis: 'w' | 'h' | 'd', value: number) => boolean;
  /** A sink or hob off its worktop: onto the nearest one, or given a cabinet of its own (worktop-commands.ts). */
  readonly moveOntoWorktop?: (piece: number) => boolean;
  readonly putCabinetUnder?: (piece: number) => boolean;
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
      piece.state.sel = action.bay;
      piece.state.item = -1; piece.state.divider = -1; piece.state.space = null;
      ports.splitSelectedBay();
      return true;
    case 'thicker-shelves':
      if (action.bay < 0 || action.bay >= piece.state.n) return false;
      ports.select(piece.id);
      ports.thickerShelves(piece.id, action.bay);
      return true;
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
    case 'onto-worktop':
      ports.select(piece.id);
      return ports.moveOntoWorktop?.(piece.id) ?? false;
    case 'cabinet-under':
      ports.select(piece.id);
      return ports.putCabinetUnder?.(piece.id) ?? false;
  }
}
