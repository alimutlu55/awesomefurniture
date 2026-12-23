/**
 * Furniture: the kinds of product the editor builds.
 *
 * THIS IS THE ONLY PLACE THAT LISTS FURNITURE KINDS. The Furniture toolbar, the saved-project format,
 * Add item, size limits and duplication all ask the module of the furniture they work on. To add a kind
 * of furniture, write its trait record (furniture-traits.ts, where `Record<FurnitureKind, …>` makes the
 * compiler ask for one per kind) and its module (see furniture-module.ts), and add the module here.
 */
import { WARDROBE_MODULE } from './wardrobe/wardrobe-module';
import { KITCHEN_MODULE } from './kitchen/kitchen-module';
import { type FurnitureDesign, furnitureKind, type FurnitureKind } from '../../design/domain/furniture/furniture-traits';
import type { FurnitureModule } from './furniture-module';

export type { FurnitureKind, FurnitureModule };
export const FURNITURE: readonly FurnitureModule[] = [WARDROBE_MODULE, KITCHEN_MODULE];
export const FURNITURE_KINDS = FURNITURE.map(m => m.key);

export const furnitureModule = (design: Pick<FurnitureDesign, 'product'>): FurnitureModule =>
  FURNITURE.find(m => m.key === furnitureKind(design)) ?? WARDROBE_MODULE;
