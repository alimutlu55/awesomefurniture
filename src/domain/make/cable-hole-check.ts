import { cableHolesOf, type CableHole, withCableBoards } from '../wardrobe/cable-hole';
import { cablePlace, offersGrommets } from '../wardrobe/cable-hole-rules';
import type { EditorDesign } from '../wardrobe/editor-design';
import { makePiece } from './make-parts';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Whether a section's cable hole can be made, with every reason there is: the board for it, what stands behind it
 * (wardrobe/cable-hole-rules.ts), and the holes and grooves already in that board, as Make sets the piece out and checks its
 * drilling (bore-clearance.ts). Asked by the choice in Size and its command, by the gate every edit passes and by an
 * agent's step: one answer on every route. A reason is a clause that follows a colon.
 */

const PIECE = 1;
/** Why the hole cannot be made in the piece as it is, or nothing. The hole is one of its own. */
export function cableHoleFault(studioCtx: StudioContext, design: EditorDesign, hole: CableHole): string | undefined {
  const answer = cablePlace(studioCtx, design, hole);
  if (!('place' in answer)) return 'missing' in answer ? answer.missing : answer.blocked;
  const made = makePiece(studioCtx, { pieces: [{ id: PIECE, name: '', x: 0, y: 0, z: 0, angle: 0, design }] }, PIECE);
  const { board } = answer.place, cut = made?.findings.some(f => f.board === board && (f.a.kind === 'cable' || f.b?.kind === 'cable'));
  return cut ? 'the holes that join the piece together are there' : undefined;
}
/** Why section `hole.bay` cannot be given the hole, or nothing: the business offers no grommet, or it cannot be made. */
export const cableHoleProblem = (studioCtx: StudioContext, design: EditorDesign, hole: CableHole): string | undefined =>
  !offersGrommets(studioCtx) ? 'no cable grommet is offered'
    : cableHoleFault(studioCtx, { ...design, cableHoles: withCableBoards(design, hole.bay, [...cableHolesOf(design).filter(h => h.bay === hole.bay).map(h => h.in), hole.in]) }, hole);

/** The piece's cable holes that can be made, and those that cannot with why (one whose section is gone too). */
export function settledCableHoles(studioCtx: StudioContext, design: EditorDesign): { readonly kept: readonly CableHole[]; readonly lost: readonly { readonly hole: CableHole; readonly reason: string }[] } {
  const asked = (design.cableHoles ?? []).map(hole => ({ hole, reason: cableHoleFault(studioCtx, design, hole) }));
  return { kept: asked.filter(a => !a.reason).map(a => a.hole), lost: asked.flatMap(({ hole, reason }) => reason ? [{ hole, reason }] : []) };
}
