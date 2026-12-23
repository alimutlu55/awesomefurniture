import { allows } from '../construction/parameter-limit';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../studio-context';
/** The thicknesses offered of what a top may be, millimetres; its parameter (make/top-parameters.ts) allows any between
 * its ends, and a studio's own list or range decides what of these it offers. */
const TOP_THICKNESSES_MM = [18, 25, 38];

/** The thicknesses the piece's top may be cut in here, thinnest first: what Legs & top offers and what a weak top is made of instead
 * (engine/physics/thicker-top.ts). Whether its material is sold in one, and the inside gives it room, `withTop` says. */
export function topStocks(studioCtx: StudioContext, design: EditorDesign): number[] {
  const limit = studioCtx.limits.limitFor(studioCtx, 'topThickness', design);
  return [...new Set(limit.kind === 'list' ? limit.values : TOP_THICKNESSES_MM.filter(mm => allows(limit, mm)))].sort((a, b) => a - b);
}
