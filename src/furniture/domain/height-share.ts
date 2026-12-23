import { shareHeight, type HeightClamp } from './kitchen/kitchen-fill';
import { interiorFloorOf } from './wardrobe/carcass';
import { frontStacks, proportionFronts } from './wardrobe/drawer-stacks';
import type { EditorDesign, EditorItem } from '../../design/domain/wardrobe/editor-design';
import { fittingHeightsOf } from './wardrobe/fitting-size-values';
import { topThickness } from './wardrobe/top-values';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** To a hundredth of a centimetre, as the fittings' heights are kept. */
const round = (cm: number) => Math.round(cm * 100) / 100;

/** A bay's fittings in a room `inside` cm high that was `was`: each, and the room left empty between them, takes its share.
 * What is at its highest leaves the rest to what may still grow (the drawer under an oven), the lowest first. Null where
 * they do not go in, or where a strip would open that was not there (over a dishwasher that grows no taller). */
function shareBay(items: readonly EditorItem[], was: number, inside: number, heights: HeightClamp): EditorItem[] | null {
  const parts: [string, number][] = [];
  let at = 0;
  for (const it of items) {
    const y0 = Number.isFinite(it.y) ? it.y! : at;
    if (y0 > at + .01) parts.push(['', y0 - at]);
    parts.push([it.k, it.h]);
    at = Math.max(at, y0 + it.h);
  }
  if (was > at + .01) parts.push(['', was - at]);
  const shared = shareHeight(parts, inside, heights), room = parts.length > items.length;
  let left = round(inside - shared.reduce((sum, it) => sum + it.h, 0));
  if (left < -.01 || shared.some(it => (it.y ?? 0) + it.h > inside + .01)) return null;
  if (!room) for (const it of shared) {
    const more = Math.max(0, Math.min(left, heights(it.k).max - it.h));
    it.h = round(it.h + more);
    left = round(left - more);
  }
  if (!room && left > .05) return null;
  let y = 0;
  return items.map((it, i) => {
    const { y: placed, ...rest } = structuredClone(it), { h, y: over } = shared[i]!, from = over ?? y;
    y = from + h;
    return { ...rest, h, ...(placed !== undefined || over !== undefined ? { y: round(from) } : {}) };
  });
}

/**
 * A piece made `h` cm high with what stands in it as it stood: every bay's fittings share the new room as they shared the
 * old, and drawers whose fronts were alike stay alike. Null where that cannot be: something in it goes no lower or no
 * taller, or a loose board parts a bay (the person's own, which a new height leaves where it is).
 */
export function atHeight(studioCtx: StudioContext, design: EditorDesign, h: number): EditorDesign | null {
  if (design.dividers.length) return null;
  const top = topThickness(studioCtx, design), clear = (height: number) => round(height - interiorFloorOf(studioCtx, design) - top);
  const was = clear(design.h), inside = clear(h), secs = structuredClone(design.secs);
  for (let i = 0; i < design.n; i++) {
    if (!secs[i]?.length) continue;
    const bay = shareBay(secs[i]!, was, inside, kind => fittingHeightsOf(design, kind));
    if (!bay) return null;
    secs[i] = bay;
  }
  const next: EditorDesign = { ...structuredClone(design), h, secs }, before = frontStacks(studioCtx, design);
  next.secs = proportionFronts(next, frontStacks(studioCtx, next), stack => before.find(s => s.bay === stack.bay && s.items.join() === stack.items.join())?.fronts ?? stack.fronts);
  return next;
}
