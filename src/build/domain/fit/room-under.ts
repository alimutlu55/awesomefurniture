import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { hangingIn } from '../../../layout/domain/kitchen/let-in-bodies';
import { worktopsOf } from '../../../layout/domain/kitchen/on-worktop';
import { worktopCutouts } from '../../../layout/domain/kitchen/worktop-cutouts';
import type { RoomAt } from '../../../layout/domain/kitchen/worktop-places';
import { makePlacedPiece } from '../make-parts';
import { fitDefects } from './fit-proof';
import { newFault } from './new-fault';

/**
 * Whether the cabinets of a scene have room under the worktop for a sink or hob, asked of a place before it is put there.
 * It is the fit proof's own answer (fit-proof.ts): each cabinet it would hang in is proved with it in it, and may have no
 * fault that it has not with nothing in it. Nothing else of the scene is asked, so a fault somewhere else, or one the
 * cabinet has anyway, never says that a sink has no room. Each cabinet is made once, however many places are asked.
 */
export function roomUnder(studioCtx: StudioContext, placed: readonly PlacedPiece[]): RoomAt {
  const cabinets = placed.filter(piece => !isWorktopFixture(piece.design)), units = cabinets.map(({ id, x, y, z, angle, design }) => ({ id, x, y, z, angle, state: design }));
  const tops = worktopsOf(studioCtx, units, true), known = new Map<number | string, ReturnType<typeof emptied>>();
  /** A cabinet with nothing let in over it, and what is wrong with it as it is. */
  function emptied(id: number | string) {
    const made = makePlacedPiece(studioCtx, { ...cabinets.find(piece => piece.id === id)!, letIn: [] }, placed);
    return made && { made, faults: fitDefects(studioCtx, made) };
  }
  const cabinet = (id: number | string) => { if (!known.has(id)) known.set(id, emptied(id)); return known.get(id)!; };
  return fixture => [...hangingIn(worktopCutouts(studioCtx, tops, [fixture]), units)].every(([id, letIn]) => {
    const under = cabinet(id);
    return !under || !newFault(under.faults, fitDefects(studioCtx, { ...under.made, piece: { ...under.made.piece, letIn } }));
  });
}
