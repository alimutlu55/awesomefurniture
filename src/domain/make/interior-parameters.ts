import { defineParameter, type ParameterDesign } from '../construction/parameter-registry';
import { kitchenShelfFitMm, type KitchenShelfFit } from '../kitchen/kitchen-shelves';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { faceRails, minHangingDepthFallbackMm, railDropFallbackMm } from '../wardrobe/interior-values';
import { isCabinetPiece, isKitchenCarcass } from './board-values';
import { saveField, savedField } from './construction-fields';
import { INTERIOR_CONSTRUCTION_MM } from './make-construction';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The inside of a piece as parameters (B14): a hanging rail's drop and the depth a side-facing rail needs (wardrobes and
 * storage pieces), and a kitchen shelf's insets (kitchen units with a carcass). Saved under `design.construction` in whole
 * mm (interior-values.ts and kitchen-shelves.ts read them). None has an editor field: a business sets them (B42's admin)
 * and new pieces are stamped with them.
 */

/** The piece with each fixed rail faced as its new hanging depth asks, as a resize faces them (interior-values.ts
 * faceRails: front only where the clear depth is short and the rail is wide enough; never removed). */
function withRailsFaced(studioCtx: StudioContext, design: ParameterDesign): ParameterDesign {
  const widths: number[] = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null })).widths();
  design.secs.slice(0, design.n).forEach((bay, i) => faceRails(studioCtx, design, bay, widths[i] ?? 0));
  return design;
}
/** A kitchen shelf's inset when the piece saves none. */
const shelfFallback = (key: keyof KitchenShelfFit) => () => kitchenShelfFitMm({})[key];

/** How far a hanging rail's centre sits below the top of its space, so hanger hooks clear the board above. */
export const RAIL_DROP_PARAMETER = defineParameter({
  key: 'railDrop', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.railDropMm, levels: ['business', 'piece'],
  help: 'How far a hanging rail sits below the board above it, so hanger hooks clear the board.',
  group: 'interior', label: 'Rail drop', field: false,
  saved: savedField('railDropMm', isCabinetPiece),
  fallback: railDropFallbackMm,
  assign: saveField('railDropMm', isCabinetPiece),
  appliesTo: (_studioCtx, ...args) => isCabinetPiece(...args),
});

/** The clear fitting depth a side-facing hanging rail needs; a shallower piece hangs its fixed rails facing the front. */
export const MIN_HANGING_DEPTH_PARAMETER = defineParameter({
  key: 'minHangingDepth', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.minHangingDepthMm, levels: ['business', 'piece'],
  help: 'The clear depth a hanging rail needs to run side to side; a shallower piece hangs it facing the front.',
  group: 'interior', label: 'Hanging depth', field: false,
  saved: savedField('minHangingDepthMm', isCabinetPiece),
  fallback: minHangingDepthFallbackMm,
  assign: (studioCtx: StudioContext, design, mm) => {
    const next = saveField('minHangingDepthMm', isCabinetPiece)(studioCtx, design, mm);
    return next && withRailsFaced(studioCtx, next);
  },
  appliesTo: (_studioCtx, ...args) => isCabinetPiece(...args),
});

/** How far a kitchen shelf stands in front of the back's face. */
export const KITCHEN_SHELF_BACK_GAP_PARAMETER = defineParameter({
  key: 'kitchenShelfBackGap', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.kitchenShelfBackGapMm, levels: ['business', 'piece'],
  help: 'How far a kitchen shelf stands in front of the back.',
  group: 'interior', label: 'Shelf gap at the back', field: false,
  saved: savedField('kitchenShelfBackGapMm', isKitchenCarcass),
  fallback: shelfFallback('backGap'),
  assign: saveField('kitchenShelfBackGapMm', isKitchenCarcass),
  appliesTo: (_studioCtx, ...args) => isKitchenCarcass(...args),
});

/** How far a kitchen shelf stops behind the carcass's front edge. */
export const KITCHEN_SHELF_FRONT_INSET_PARAMETER = defineParameter({
  key: 'kitchenShelfFrontInset', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.kitchenShelfFrontInsetMm, levels: ['business', 'piece'],
  help: 'How far a kitchen shelf stops behind the front edge of the carcass.',
  group: 'interior', label: 'Shelf inset at the front', field: false,
  saved: savedField('kitchenShelfFrontInsetMm', isKitchenCarcass),
  fallback: shelfFallback('frontInset'),
  assign: saveField('kitchenShelfFrontInsetMm', isKitchenCarcass),
  appliesTo: (_studioCtx, ...args) => isKitchenCarcass(...args),
});

/** The gap each side of a kitchen shelf. */
export const KITCHEN_SHELF_SIDE_GAP_PARAMETER = defineParameter({
  key: 'kitchenShelfSideGap', unit: 'mm', platform: INTERIOR_CONSTRUCTION_MM.kitchenShelfSideGapMm, levels: ['business', 'piece'],
  help: 'The gap at each side of a kitchen shelf.',
  group: 'interior', label: 'Shelf gap at each side', field: false,
  saved: savedField('kitchenShelfSideGapMm', isKitchenCarcass),
  fallback: shelfFallback('sideGap'),
  assign: saveField('kitchenShelfSideGapMm', isKitchenCarcass),
  appliesTo: (_studioCtx, ...args) => isKitchenCarcass(...args),
});

export const INTERIOR_PARAMETERS = [
  RAIL_DROP_PARAMETER, MIN_HANGING_DEPTH_PARAMETER,
  KITCHEN_SHELF_BACK_GAP_PARAMETER, KITCHEN_SHELF_FRONT_INSET_PARAMETER, KITCHEN_SHELF_SIDE_GAP_PARAMETER,
] as const;
