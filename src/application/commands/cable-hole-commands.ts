import type { EditorState } from '../projects/editor-scene';
import type { CommandEffects } from './command-effects';
import { CABLE_BOARDS, type CableBoard, cableBoardsIn, setCableHoles as setOn, withCableBoards } from '../../domain/wardrobe/cable-hole';
import { grommetSizes } from '../../domain/wardrobe/cable-hole-rules';
import { furnitureModule } from '../../domain/furniture/furniture';
import { CABLE_GROMMET_ENTRY } from '../../domain/hardware/cable-hardware';
import { HARDWARE_PIECES_SLOT, hardwareCollectionKey } from '../../domain/hardware/hardware-collections';
import { pieceVariant, withHardwareVariant } from '../../domain/hardware/piece-variants';
import { cableHoleProblem, settledCableHoles } from '../../domain/make/cable-hole-check';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

type CableHoleEffects = Required<Pick<CommandEffects, 'checkpoint' | 'changed' | 'refused'>>;

/** The cable holes of a piece: the chosen section's, in its top, its back or both, and the grommet they all take. One undo
 * step each; a hole that cannot be made is refused with the reason (make/cable-hole-check.ts). */
export function createCableHoleCommands({ studioCtx, getDesign, effects }: { readonly studioCtx: StudioContext; getDesign: () => EditorState; effects: CableHoleEffects }) {
  requireStudioCtx(studioCtx, 'createCableHoleCommands');
  const refuse = (bay: number, board: CableBoard, reason: string) => { effects.refused(`Section ${bay + 1} cannot have a cable hole in its ${board}: ${reason}.`); return false; };
  function commit(change: () => void): boolean {
    effects.checkpoint();
    getDesign().proposal = null;
    change();
    effects.changed();
    return true;
  }

  const withGrommet = (design: EditorState, id: string) => withHardwareVariant(studioCtx, design, CABLE_GROMMET_ENTRY.key, id);
  /** The piece with a grommet the business offers: its own where it is offered, else the one a new piece gets. */
  function withOfferedGrommet(design: EditorState): EditorState {
    const offered = grommetSizes(studioCtx), own = pieceVariant(studioCtx, design, CABLE_GROMMET_ENTRY).key;
    if (!offered.length || offered.some(size => size.id === own)) return design;
    const starting = studioCtx.stamp.collections.get(hardwareCollectionKey(CABLE_GROMMET_ENTRY)!).defaultFor(HARDWARE_PIECES_SLOT, furnitureModule(design).key);
    return withGrommet(design, starting ?? offered[0]!.id);
  }

  /** Section `bay`'s cable holes: in these boards, and only these. */
  function setCableHoles(bay: number, boards: readonly CableBoard[]): boolean {
    const design = getDesign(), was = cableBoardsIn(design, bay);
    if (bay < 0 || bay >= design.n || CABLE_BOARDS.every(board => was.includes(board) === boards.includes(board))) return false;
    const next = withOfferedGrommet(design);
    for (const board of CABLE_BOARDS) if (boards.includes(board) && !was.includes(board)) {
      const reason = cableHoleProblem(studioCtx, next, { bay, in: board });
      if (reason) return refuse(bay, board, reason);
    }
    return commit(() => {
      if (next !== design) design.construction = next.construction;
      setOn(design, withCableBoards(design, bay, boards));
    });
  }

  /** The grommet every cable hole of the piece takes, by its item id: a wider one only where each hole still has room. */
  function setCableGrommet(id: string): boolean {
    const design = getDesign(), next = withGrommet(design, id);
    if (next === design || !grommetSizes(studioCtx).some(size => size.id === id)) return false;
    const lost = settledCableHoles(studioCtx, next).lost[0];
    return lost ? refuse(lost.hole.bay, lost.hole.in, lost.reason) : commit(() => { design.construction = next.construction; });
  }
  return { setCableHoles, setCableGrommet };
}
