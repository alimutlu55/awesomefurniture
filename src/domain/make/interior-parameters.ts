import { defineParameter, type ParameterDesign } from '../construction/parameter-registry';
import { kitchenShelfFitMm, type KitchenShelfFit } from '../kitchen/kitchen-shelves';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { faceRails, minHangingDepthFallbackMm, railDropFallbackMm } from '../wardrobe/interior-values';
import { isCabinetPiece, isKitchenCarcass } from './board-values';
import { INTERIOR_CONSTRUCTION_MM, type Construction, constructionOf } from './make-construction';

/**
 * The inside of a piece as parameters (B14): a hanging rail's drop and the depth a side-facing rail needs (wardrobes and
 * storage pieces), and a kitchen shelf's insets (kitchen units with a carcass). Saved under `design.construction` in whole
 * mm (interior-values.ts and kitchen-shelves.ts read them). None has an editor field: a business sets them (B42's admin)
 * and new pieces are stamped with them.
 */

type SavedField = keyof typeof INTERIOR_CONSTRUCTION_MM;
const saveField = (field: SavedField, applies: (d: ParameterDesign) => boolean) => (design: ParameterDesign, mm: number): ParameterDesign | null => {
  if (!applies(design)) return null;
  const construction: Construction = constructionOf({ construction: { ...constructionOf(design), [field]: mm } });
  return { ...structuredClone(design), construction };
};
const savedField = (field: SavedField, applies: (d: ParameterDesign) => boolean) => (design: ParameterDesign) =>
  applies(design) ? constructionOf(design)[field] : undefined;
/** The piece with each fixed rail faced as its new hanging depth asks, as a resize faces them (interior-values.ts
 * faceRails: front only where the clear depth is short and the rail is wide enough; never removed). */
function withRailsFaced(design: ParameterDesign): ParameterDesign {
  const widths: number[] = createWardrobeGeometry(() => ({ ...design, sel: 0, item: -1, divider: -1, space: null })).widths();
  design.secs.slice(0, design.n).forEach((bay, i) => faceRails(design, bay, widths[i] ?? 0));
  return design;
}
/** A kitchen shelf's inset when the piece saves none. */
const shelfFallback = (key: keyof KitchenShelfFit) => () => kitchenShelfFitMm({})[key];

/** How far a hanging rail's centre sits below the top of its space, so hanger hooks clear the board above. */
export const RAIL_DROP_PARAMETER = defineParameter({
  key: 'railDrop', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.railDropMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Rail drop', field: false,
  saved: savedField('railDropMm', isCabinetPiece),
  fallback: railDropFallbackMm,
  assign: saveField('railDropMm', isCabinetPiece),
  appliesTo: isCabinetPiece,
});

/** The clear fitting depth a side-facing hanging rail needs; a shallower piece hangs its fixed rails facing the front. */
export const MIN_HANGING_DEPTH_PARAMETER = defineParameter({
  key: 'minHangingDepth', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.minHangingDepthMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Hanging depth', field: false,
  saved: savedField('minHangingDepthMm', isCabinetPiece),
  fallback: minHangingDepthFallbackMm,
  assign: (design, mm) => {
    const next = saveField('minHangingDepthMm', isCabinetPiece)(design, mm);
    return next && withRailsFaced(next);
  },
  appliesTo: isCabinetPiece,
});

/** How far a kitchen shelf stands in front of the back's face. */
export const KITCHEN_SHELF_BACK_GAP_PARAMETER = defineParameter({
  key: 'kitchenShelfBackGap', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.kitchenShelfBackGapMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Shelf gap at the back', field: false,
  saved: savedField('kitchenShelfBackGapMm', isKitchenCarcass),
  fallback: shelfFallback('backGap'),
  assign: saveField('kitchenShelfBackGapMm', isKitchenCarcass),
  appliesTo: isKitchenCarcass,
});

/** How far a kitchen shelf stops behind the carcass's front edge. */
export const KITCHEN_SHELF_FRONT_INSET_PARAMETER = defineParameter({
  key: 'kitchenShelfFrontInset', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.kitchenShelfFrontInsetMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Shelf inset at the front', field: false,
  saved: savedField('kitchenShelfFrontInsetMm', isKitchenCarcass),
  fallback: shelfFallback('frontInset'),
  assign: saveField('kitchenShelfFrontInsetMm', isKitchenCarcass),
  appliesTo: isKitchenCarcass,
});

/** The gap each side of a kitchen shelf. */
export const KITCHEN_SHELF_SIDE_GAP_PARAMETER = defineParameter({
  key: 'kitchenShelfSideGap', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.kitchenShelfSideGapMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Shelf gap at each side', field: false,
  saved: savedField('kitchenShelfSideGapMm', isKitchenCarcass),
  fallback: shelfFallback('sideGap'),
  assign: saveField('kitchenShelfSideGapMm', isKitchenCarcass),
  appliesTo: isKitchenCarcass,
});

export const INTERIOR_PARAMETERS = [
  RAIL_DROP_PARAMETER, MIN_HANGING_DEPTH_PARAMETER,
  KITCHEN_SHELF_BACK_GAP_PARAMETER, KITCHEN_SHELF_FRONT_INSET_PARAMETER, KITCHEN_SHELF_SIDE_GAP_PARAMETER,
] as const;
