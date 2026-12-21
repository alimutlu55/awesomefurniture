import { BACK, backMaking } from './back-methods';
import { methodRefusal, withMethod } from './piece-methods';
import { supportsNailedBack } from '../wardrobe/carcass';
import type { EditorDesign } from '../wardrobe/editor-design';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Why the piece cannot be built with `method` in `family`, or nothing when it can: what the method refuses on this piece
 * (`methodRefusal`: a rail top with no worktop over it, a mitre without its connector), and a nailed back thicker than the
 * nail entry holds. Read by Make's switches and the command that sets them.
 */
export function choiceRefusal(studioCtx: StudioContext, design: EditorDesign, family: string, method: string): string | undefined {
  if (family === BACK.key && backMaking(method).nailed && !supportsNailedBack(studioCtx, design)) return 'The back is too thick to nail';
  return methodRefusal(withMethod(design, family, method), family);
}
