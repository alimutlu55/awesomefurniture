import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { defineParameter, type ParameterAssignContext } from './parameter-registry';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { findDecor } from '../../../catalogue/domain/materials/decor-catalog';
import {
  DEFAULT_BACK_LIP_MM, DEFAULT_BACK_MM, DEFAULT_FITTING_SETBACK_MM, DEFAULT_PARTITION_SETBACK_MM, savedBackThicknessMm,
} from '../wardrobe/back-values';
import { withBackStock } from '../boards/board-stock-selection';
import { resolveBoardStock } from '../make/stock-match';
import { hasCarcass, hasLegacyWholePieceStock } from '../../../catalogue/domain/make/board-values';
import { saveField, savedField } from './construction-fields';
import { BACK_CONSTRUCTION_MM } from '../../../design/domain/make/make-construction';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The back and the setbacks as parameters, saved under `design.construction` in whole millimetres (back-values.ts reads
 * them). None has an editor field: a business sets them (B42's admin), and new pieces are stamped with them.
 */

/** The back's thickness is the backing material's stock (D4). With offered materials (stamping, a business's choice) it
 * picks the backing of the same board at that thickness; a nailed back stops at the nail's 8 mm (`boards: ['back']`), so a
 * thicker back needs the grooved method, chosen in Make. It does not apply to an old whole-piece stock: there the back
 * follows the carcass, as before, and may be thicker than a nail allows (wardrobeBackThickness still reads it). */
export const BACK_THICKNESS = defineParameter({
  key: 'backThickness', unit: 'mm', platform: BACK_CONSTRUCTION_MM.backThicknessMm, levels: ['business', 'piece'],
  help: 'How thick the back board is.',
  group: 'backs', label: 'Back thickness', field: false, boards: ['back'], stock: 'back',
  saved: (d, studioCtx) => savedBackThicknessMm(studioCtx, d),
  unsaved: 'The platform\'s back board, cut from no stock of its own.',
  fallback: () => DEFAULT_BACK_MM,
  assign: (design, backThicknessMm, studioCtx: StudioContext, context?: ParameterAssignContext) => {
    if (!hasCarcass(design)) return null;
    if (hasLegacyWholePieceStock(studioCtx, design)) {
      context?.onReject?.('does-not-fit', 'backThickness follows the carcass stock on this piece');
      return null;
    }
    if (context?.materials) {
      const materials = resolveMaterials(design);
      const stock = resolveBoardStock(context.materials, materials.backingDecorId ?? materials.carcassDecorId, backThicknessMm, 'backing');
      if (stock.ok === false) {
        context.onReject?.(stock.reason, stock.message);
        return null;
      }
      return withBackStock(structuredClone(design), stock.value, context.materials);
    }
    const now = constructionOf(design), backing = design.materials?.backingDecorId;
    const matches = !!backing && findDecor(studioCtx, backing)?.thicknessMm === backThicknessMm;
    const stockBacked = matches ? now.stockBacked : now.stockBacked?.filter(role => role !== 'back');
    return { ...structuredClone(design), construction: constructionOf({ construction: { ...now, backThicknessMm, stockBacked } }) };
  },
  appliesTo: (design, studioCtx: StudioContext) => hasCarcass(design) && !hasLegacyWholePieceStock(studioCtx, design),
});

/** How far a grooved back stands in from the rear. Set on every carcass piece, so a business default reaches nailed
 * pieces too and takes effect once the back is grooved. B58 moves it into the grooved method, keeping the key (D10). */
export const BACK_GROOVE_LIP = defineParameter({
  key: 'backGrooveLip', unit: 'mm', platform: BACK_CONSTRUCTION_MM.backLipMm, levels: ['business', 'piece'],
  help: 'How far a grooved back sits in from the rear edge of the boards around it.',
  group: 'backs', label: 'Back groove lip', field: false,
  saved: savedField('backLipMm', hasCarcass),
  fallback: () => DEFAULT_BACK_LIP_MM,
  assign: saveField('backLipMm', hasCarcass),
  appliesTo: hasCarcass,
});

/** How far the base, and partitions no hinged or glass door bears on, stop behind the front. */
export const PARTITION_SETBACK_PARAMETER = defineParameter({
  key: 'partitionSetback', unit: 'mm', platform: BACK_CONSTRUCTION_MM.partitionSetbackMm, levels: ['business', 'piece'],
  help: 'How far the base and the partitions stop behind the front edge.',
  group: 'backs', label: 'Partition setback', field: false,
  saved: savedField('partitionSetbackMm', hasCarcass),
  fallback: () => DEFAULT_PARTITION_SETBACK_MM,
  assign: saveField('partitionSetbackMm', hasCarcass),
  appliesTo: hasCarcass,
});

/** How far shelves and fitting boards stop behind the front. Kitchen shelves have their own insets (kitchen-shelves.ts). */
export const FITTING_SETBACK_PARAMETER = defineParameter({
  key: 'fittingSetback', unit: 'mm', platform: BACK_CONSTRUCTION_MM.fittingSetbackMm, levels: ['business', 'piece'],
  help: 'How far shelves and fitting boards stop behind the front edge.',
  group: 'backs', label: 'Fitting setback', field: false,
  saved: savedField('fittingSetbackMm', hasCarcass),
  fallback: () => DEFAULT_FITTING_SETBACK_MM,
  assign: (design, mm) => isKitchen(design) ? null : saveField('fittingSetbackMm', hasCarcass)(design, mm),
  appliesTo: (design) => hasCarcass(design) && !isKitchen(design),
});

export const BACK_PARAMETERS = [BACK_THICKNESS, BACK_GROOVE_LIP, PARTITION_SETBACK_PARAMETER, FITTING_SETBACK_PARAMETER] as const;
