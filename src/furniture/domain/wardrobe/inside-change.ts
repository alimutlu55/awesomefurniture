import { refitToInterior } from '../stand-refit';
import { fitPanelThickness } from '../make/panel-thickness';
import { interiorFloorOf } from './carcass';
import { keepSizing, keepsSizing, stretchStacks } from './drawer-stacks';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { topThickness } from './top-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** What stands this near the top's underside reaches it, cm (as a stand's refit has it). */
const NEAR = .05;

/** Why the inside cannot give up what is asked: a fitting is as low as it goes, a board or fitting has no room left, or drawers
 * set out by their fronts would lose their proportions. */
export type InsideRefusal = 'heights' | 'room' | 'proportion';

/**
 * A piece whose inside changed height while its outer size stayed (a thicker top, taller legs): `next`, with what stands in it
 * refitted. The fittings that reach the top share what is taken or given (stand-refit.ts), and drawers set out by their
 * fronts are set out the same way again. So changing it back gives back the same piece. Or why the inside cannot give it.
 */
export function withInside(studioCtx: StudioContext, design: EditorDesign, next: EditorDesign): { readonly design: EditorDesign } | { readonly refusal: InsideRefusal } {
  const inside = insideOf(studioCtx, design, next);
  if (!inside) return { refusal: 'heights' };
  const refitted = { ...next, secs: inside }, whole = fitPanelThickness(studioCtx, design, { ...refitted, secs: keepSizing(studioCtx, design, refitted) as EditorDesign['secs'] });
  if (!whole) return { refusal: 'room' };
  return keepsSizing(studioCtx, design, whole) ? { design: whole } : { refusal: 'proportion' };
}

/** The piece's fittings under the top as `next` has it over its floor: what stands to the old top's underside follows it, and
 * what stands just short of it gives up only what is taken of its room. Null where the inside cannot give it. */
function insideOf(studioCtx: StudioContext, design: EditorDesign, next: EditorDesign): EditorDesign['secs'] | null {
  const cm = (v: number) => Math.round(v * 100) / 100, clear = (d: EditorDesign) => cm(d.h - interiorFloorOf(studioCtx, d) - topThickness(studioCtx, d));
  const under = clear(design), now = clear(next), by = cm(now - under);
  if (!by) return design.secs;
  const change = (top: number) => Math.abs(top - under) < NEAR ? by : Math.min(0, cm(now - top)) || 0;
  let secs: EditorDesign['secs'] | null = stretchStacks(studioCtx, design, highest => change((highest.y ?? NaN) + highest.h));
  const tops = [under, ...new Set(secs.map(items => cm(Math.max(0, ...items.map(it => (it.y ?? NaN) + it.h)))).filter(top => top > now + NEAR && top < under - NEAR))];
  for (const top of tops) secs = secs && refitToInterior(studioCtx, { ...next, secs }, top, change(top));
  return secs;
}
