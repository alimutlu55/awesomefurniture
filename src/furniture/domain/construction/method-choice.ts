import { BACK, backMaking } from '../../../catalogue/domain/construction/back-methods';
import { DRAWER_BOX, drawerBoxMakingOf } from '../../../catalogue/domain/construction/drawer-box-methods';
import { drawerWallsMm } from '../boards/drawer-walls';
import { methodRefusal, withMethod } from './piece-methods';
import { supportsNailedBack } from '../wardrobe/carcass';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Why the piece cannot be built with `method` in `family`, or nothing when it can: what the method refuses on this piece
 * (`methodRefusal`: a rail top with no worktop over it, a mitre without its connector), a nailed back thicker than the
 * nail entry holds, and drawer walls the method's fasteners do not join. Read by Make's switches and the command that sets them.
 */
export function choiceRefusal(studioCtx: StudioContext, design: EditorDesign, family: string, method: string): string | undefined {
  if (family === BACK.key && backMaking(method).nailed && !supportsNailedBack(studioCtx, design)) return 'The back is too thick to nail';
  if (family === DRAWER_BOX.key) {
    const { named, wallMm: { min, max } } = drawerBoxMakingOf(method), wall = drawerWallsMm(studioCtx, design).find(mm => mm < min || mm > max);
    if (wall !== undefined) return `The drawer sides are ${wall} mm thick. For ${named} they must be ${min} to ${max} mm.`;
  }
  return methodRefusal(withMethod(design, family, method), family);
}
