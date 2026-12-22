import type { MountedBoard } from '../drawings/cabinet-boards';
import { cableHolesOf, type CableHole } from '../wardrobe/cable-hole';
import { cablePlace } from '../wardrobe/cable-hole-rules';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { Fitting, Hole } from './make-joints';

import type { StudioContext } from '../catalog/studio-context';
/** Each cable hole of the piece as it is made: bored right through its board from the face on show, where the piece's rule
 * puts it (cable-hole-rules.ts), and its grommet. One that something stands in the way of is not bored. */
export function cableGrommets(studioCtx: StudioContext, design: EditorDesign, boards: readonly MountedBoard[]): { readonly fitting: Fitting; readonly hole: Hole; readonly of: CableHole }[] {
  return cableHolesOf(design).flatMap(of => {
    const answer = cablePlace(studioCtx, design, of, boards);
    if (!('place' in answer)) return [];
    const { board, at, axis, d } = answer.place;
    return [{ of, fitting: { kind: 'cableGrommet' as const, at, axis, boards: [board], size: String(d) }, hole: { board, kind: 'cable' as const, at, axis, sign: -1 as const, d, depth: 0 } }];
  });
}
