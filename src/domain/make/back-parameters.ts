import { defineParameter, type ParameterAssignContext, type ParameterDesign } from '../construction/parameter-registry';
import { isKitchen } from '../furniture/furniture-module';
import { resolveMaterials } from '../materials/configured-materials';
import { findDecor } from '../materials/decor-catalog';
import {
  DEFAULT_BACK_LIP_MM, DEFAULT_BACK_MM, DEFAULT_FITTING_SETBACK_MM, DEFAULT_PARTITION_SETBACK_MM, savedBackThicknessMm,
} from '../wardrobe/back-values';
import { resolveBoardStock, withBackStock } from './board-stock-selection';
import { hasCarcass, hasLegacyWholePieceStock } from './board-values';
import { BACK_CONSTRUCTION_MM, type Construction, constructionOf } from './make-construction';

/**
 * The back and the setbacks as parameters, saved under `design.construction` in whole millimetres (back-values.ts reads
 * them). None has an editor field: a business sets them (B42's admin), and new pieces are stamped with them.
 */

type SavedField = 'backLipMm' | 'partitionSetbackMm' | 'fittingSetbackMm';
const saveField = (field: SavedField) => (design: ParameterDesign, mm: number): ParameterDesign | null => {
  if (!hasCarcass(design)) return null;
  const construction: Construction = constructionOf({ construction: { ...constructionOf(design), [field]: mm } });
  return { ...structuredClone(design), construction };
};
const savedField = (field: SavedField) => (design: ParameterDesign) =>
  hasCarcass(design) ? constructionOf(design)[field] : undefined;

/** The back's thickness is the backing material's stock (D4). With offered materials (stamping, a business's choice) it
 * picks the backing of the same board at that thickness; a nailed back stops at the nail's 8 mm (`boards: ['back']`), so a
 * thicker back needs the grooved method, chosen in Make. It does not apply to an old whole-piece stock: there the back
 * follows the carcass, as before, and may be thicker than a nail allows (wardrobeBackThickness still reads it). */
export const BACK_THICKNESS = defineParameter({
  key: 'backThickness', unit: 'mm', platform: BACK_CONSTRUCTION_MM.backThicknessMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Back thickness', field: false, boards: ['back'],
  saved: savedBackThicknessMm,
  fallback: () => DEFAULT_BACK_MM,
  assign: (design, backThicknessMm, context?: ParameterAssignContext) => {
    if (!hasCarcass(design)) return null;
    if (hasLegacyWholePieceStock(design)) {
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
      return withBackStock(structuredClone(design), stock.value);
    }
    const now = constructionOf(design), backing = design.materials?.backingDecorId;
    const matches = !!backing && findDecor(backing)?.thicknessMm === backThicknessMm;
    const stockBacked = matches ? now.stockBacked : now.stockBacked?.filter(role => role !== 'back');
    return { ...structuredClone(design), construction: constructionOf({ construction: { ...now, backThicknessMm, stockBacked } }) };
  },
  appliesTo: design => hasCarcass(design) && !hasLegacyWholePieceStock(design),
});

/** How far a grooved back stands in from the rear. Set on every carcass piece, so a business default reaches nailed
 * pieces too and takes effect once the back is grooved. B26 moves it into the grooved method, keeping the key (D10). */
export const BACK_GROOVE_LIP = defineParameter({
  key: 'backGrooveLip', unit: 'mm', platform: BACK_CONSTRUCTION_MM.backLipMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Back groove lip', field: false,
  saved: savedField('backLipMm'),
  fallback: () => DEFAULT_BACK_LIP_MM,
  assign: saveField('backLipMm'),
  appliesTo: hasCarcass,
});

/** How far the base, and partitions no hinged or glass door bears on, stop behind the front. */
export const PARTITION_SETBACK_PARAMETER = defineParameter({
  key: 'partitionSetback', unit: 'mm', platform: BACK_CONSTRUCTION_MM.partitionSetbackMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Partition setback', field: false,
  saved: savedField('partitionSetbackMm'),
  fallback: () => DEFAULT_PARTITION_SETBACK_MM,
  assign: saveField('partitionSetbackMm'),
  appliesTo: hasCarcass,
});

/** How far shelves and fitting boards stop behind the front. Kitchen shelves have their own insets (kitchen-shelves.ts). */
export const FITTING_SETBACK_PARAMETER = defineParameter({
  key: 'fittingSetback', unit: 'mm', platform: BACK_CONSTRUCTION_MM.fittingSetbackMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Fitting setback', field: false,
  saved: savedField('fittingSetbackMm'),
  fallback: () => DEFAULT_FITTING_SETBACK_MM,
  assign: (design, mm) => isKitchen(design) ? null : saveField('fittingSetbackMm')(design, mm),
  appliesTo: design => hasCarcass(design) && !isKitchen(design),
});

export const BACK_PARAMETERS = [BACK_THICKNESS, BACK_GROOVE_LIP, PARTITION_SETBACK_PARAMETER, FITTING_SETBACK_PARAMETER] as const;
