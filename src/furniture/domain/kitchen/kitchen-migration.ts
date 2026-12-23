import type { LeafSettings } from '../../../design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { ownsFront } from '../../../design/domain/wardrobe/fittings';
import { doorSpaces } from '../wardrobe/door-layout';
import { doorsHung } from '../wardrobe/door-shaping';
import { leafKey } from '../wardrobe/front-styles';
import { kitchenItemFrontRect, kitchenItemFrontRects } from './owned-fronts';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import { interiorFloorOf, wardrobePanelThickness } from '../wardrobe/carcass';
import type { RetiredCupboard } from './retired-cupboards';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Kitchen units saved before they hung doors (a cupboard and a sink then showed their own door; every unit was saved
 * `doors: 'none'`), opened as they looked. A legacy unit is a kitchen unit with no doors that has never been given
 * any: no `openByDefault` and no space's own leaf count. It gets doors (doorsHung) on the spaces that held a cupboard or
 * a sink, each with its default leaves, a single door keeping the hinge side its item had; every other space is left
 * open (`leaves: 0`). Stacked cupboards with no board between them are one space now, so one door. A unit with nothing
 * to close keeps no doors. Running it again changes nothing: a migrated unit has doors or is left as it was.
 *
 * A cupboard is no fitting any more: it is taken out of the file as it is read (retired-cupboards.ts), and the rooms it
 * stood in come here as `cupboards`, held as a cupboard item was, the hinge side it saved with them.
 */
export function isLegacyKitchenUnit(design: Pick<EditorDesign, 'product' | 'doors' | 'fronts'>): boolean {
  return isKitchen(design) && design.doors === 'none' && !design.fronts?.openByDefault
    && !Object.values(design.fronts?.leaves ?? {}).some(set => set.leaves !== undefined);
}

export function migrateKitchenDoors<T extends EditorDesign>(studioCtx: StudioContext, design: T, cupboards: readonly RetiredCupboard[] = []): T {
  if (!isLegacyKitchenUnit(design)) return design;
  const widths = sectionWidths(studioCtx, design), spaces = doorSpaces(studioCtx, design, widths);
  if (!spaces.length) return design;
  const secs = design.secs.map(items => items.map(it => ({ ...it })));
  // The rectangles the items' own fronts had: a cupboard's or a sink's door was there; and the rooms of the cupboards
  // taken out as the file was read.
  type Held = { bay: number; x0: number; x1: number; y0: number; y1: number; hinge: 'left' | 'right' | undefined; clear?: () => void };
  const items: Held[] = kitchenItemFrontRects(studioCtx, design).filter(r => !ownsFront(design.secs[r.bay]?.[r.index]?.k))
    .map(r => ({ ...r, hinge: secs[r.bay]![r.index]!.hinge, clear: () => { delete secs[r.bay]![r.index]!.hinge; } }));
  const stock = wardrobePanelThickness(studioCtx, design), floor = interiorFloorOf(studioCtx, design);
  const bayLeft = (bay: number) => widths.slice(0, bay).reduce((x, w) => x + w + stock, stock);
  const rooms: Held[] = cupboards.filter(c => c.bay < widths.length).map(c => ({ bay: c.bay, hinge: c.hinge,
    ...kitchenItemFrontRect(studioCtx, design, bayLeft(c.bay), { off: c.x ?? 0, w: c.w ?? widths[c.bay]!, y0: floor + c.y }, c.h) }));
  const held = [...items, ...rooms];
  const leaves: Record<string, LeafSettings> = { ...design.fronts?.leaves };
  let any = false;
  for (const s of spaces) {
    const inside = held.filter(r => r.bay === s.bay && (r.x0 + r.x1) / 2 > s.x0 && (r.x0 + r.x1) / 2 < s.x1 && (r.y0 + r.y1) / 2 > s.y0 && (r.y0 + r.y1) / 2 < s.y1);
    const key = leafKey(s.bay, s.row);
    if (!inside.length) { leaves[key] = { ...leaves[key], leaves: 0 }; continue; }
    any = true;
    // The hinge side the item's own door was set to moves to its space's door (a single leaf takes it).
    const hinge = inside.map(r => r.hinge).find(h => h !== undefined);
    for (const r of inside) r.clear?.();
    if (hinge) leaves[key] = { ...leaves[key], hinge };
  }
  if (!any) return design;
  return { ...design, secs, doors: doorsHung(studioCtx, design), fronts: { ...design.fronts, leaves } };
}
