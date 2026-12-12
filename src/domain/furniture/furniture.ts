/**
 * Furniture: the kinds of product the editor builds.
 *
 * THIS IS THE ONLY PLACE THAT LISTS FURNITURE KINDS. The Furniture toolbar, the saved-project format,
 * Add item, size limits and duplication all ask the module of the furniture they work on. To add a kind
 * of furniture, write its module (see furniture-module.ts) and add it here.
 */
import { WARDROBE_MODULE } from '../wardrobe/wardrobe-module';
import { KITCHEN_MODULE } from '../kitchen/kitchen-module';
import { furnitureKind, isKitchen, type FurnitureDesign, type FurnitureKind, type FurnitureModule } from './furniture-module';

export { furnitureKind, isKitchen, type FurnitureKind, type FurnitureModule };
export const FURNITURE: readonly FurnitureModule[] = [WARDROBE_MODULE, KITCHEN_MODULE];
export const FURNITURE_KINDS = FURNITURE.map(m => m.key);

export const furnitureModule = (design: Pick<FurnitureDesign, 'product'>): FurnitureModule =>
  FURNITURE.find(m => m.key === furnitureKind(design)) ?? WARDROBE_MODULE;

/** Whether a piece's fittings show their own fronts over its carcass, no door of the piece over them (FurnitureModule
 * .fittingFronts `overlay`: a kitchen unit's), rather than behind its doors. */
export const fittingsShowFronts = (design: Pick<FurnitureDesign, 'product'>): boolean => furnitureModule(design).fittingFronts === 'overlay';
/** Whether a piece stands in a run with its neighbours, under one plinth (FurnitureModule.sharedPlinth: kitchen units). */
export const standsInRuns = (design: Pick<FurnitureDesign, 'product'>): boolean => furnitureModule(design).sharedPlinth;
/** Whether a piece of this kind may have sliding doors (FurnitureModule.slidingDoors). */
export const takesSlidingDoors = (design: Pick<FurnitureDesign, 'product'>): boolean => furnitureModule(design).slidingDoors;
