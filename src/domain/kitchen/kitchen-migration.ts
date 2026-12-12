import type { EditorDesign } from '../wardrobe/editor-design';
import { isKitchen } from '../furniture/furniture-module';
import { ownsFront } from '../wardrobe/fittings';
import { doorSpaces } from '../wardrobe/door-layout';
import { doorsHung } from '../wardrobe/door-shaping';
import { leafKey, type LeafSettings } from '../wardrobe/front-styles';
import { kitchenItemFrontRects } from './owned-fronts';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';

/**
 * Kitchen units saved before they hung doors (a cupboard and a sink then showed their own door; every unit was saved
 * `doors: 'none'`), opened as they looked. A legacy unit is a kitchen unit with no doors that has never been given
 * any: no `openByDefault` and no space's own leaf count. It gets doors (doorsHung) on the spaces that held a cupboard or
 * a sink, each with its default leaves, a single door keeping the hinge side its item had; every other space is left
 * open (`leaves: 0`). Stacked cupboards with no board between them are one space now, so one door. A unit with nothing
 * to close keeps no doors. Running it again changes nothing: a migrated unit has doors or is left as it was.
 */
export function isLegacyKitchenUnit(design: Pick<EditorDesign, 'product' | 'doors' | 'fronts'>): boolean {
  return isKitchen(design) && design.doors === 'none' && !design.fronts?.openByDefault
    && !Object.values(design.fronts?.leaves ?? {}).some(set => set.leaves !== undefined);
}

export function migrateKitchenDoors<T extends EditorDesign>(design: T): T {
  if (!isLegacyKitchenUnit(design)) return design;
  const widths = sectionWidths(design), spaces = doorSpaces(design, widths);
  if (!spaces.length) return design;
  // The rectangles the items' own fronts had: a cupboard's or a sink's door was there.
  const held = kitchenItemFrontRects(design).filter(r => !ownsFront(design.secs[r.bay]?.[r.index]?.k));
  const leaves: Record<string, LeafSettings> = { ...design.fronts?.leaves };
  const secs = design.secs.map(items => items.map(it => ({ ...it })));
  let any = false;
  for (const s of spaces) {
    const inside = held.filter(r => r.bay === s.bay && (r.x0 + r.x1) / 2 > s.x0 && (r.x0 + r.x1) / 2 < s.x1 && (r.y0 + r.y1) / 2 > s.y0 && (r.y0 + r.y1) / 2 < s.y1);
    const key = leafKey(s.bay, s.row);
    if (!inside.length) { leaves[key] = { ...leaves[key], leaves: 0 }; continue; }
    any = true;
    // The hinge side the item's own door was set to moves to its space's door (a single leaf takes it).
    const hinge = inside.map(r => secs[r.bay]![r.index]!.hinge).find(h => h !== undefined);
    for (const r of inside) delete secs[r.bay]![r.index]!.hinge;
    if (hinge) leaves[key] = { ...leaves[key], hinge };
  }
  if (!any) return design;
  return { ...design, secs, doors: doorsHung(design), fronts: { ...design.fronts, leaves } };
}
