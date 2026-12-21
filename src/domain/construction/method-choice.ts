import { BACK, backMaking } from './back-methods';
import { methodRefusal, withMethod } from './piece-methods';
import { supportsNailedBack } from '../wardrobe/carcass';
import type { EditorDesign } from '../wardrobe/editor-design';

import type { KnownItems } from '../catalog/known-items';
/**
 * Why the piece cannot be built with `method` in `family`, or nothing when it can: what the method refuses on this piece
 * (`methodRefusal`: a rail top with no worktop over it, a mitre without its connector), and a nailed back thicker than the
 * nail entry holds. Read by Make's switches and the command that sets them.
 */
export function choiceRefusal(design: EditorDesign, family: string, method: string, known: KnownItems): string | undefined {
  if (family === BACK.key && backMaking(method).nailed && !supportsNailedBack(design, known)) return 'The back is too thick to nail';
  return methodRefusal(withMethod(design, family, method), family);
}
