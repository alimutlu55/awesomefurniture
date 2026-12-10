import { activeCatalog } from '../../domain/catalog/active-catalog';
import { offeredItem, type ItemOffer } from '../../domain/catalog/offered-item';
import { parameterRange } from '../../domain/construction/parameters';
import { DEFAULT_BOARD_MM } from '../../domain/make/board-stock';
import { applyBoardMaterial, ensureDrawerStock } from '../../domain/make/board-stock-selection';
import { hasCarcass, hasDrawers, isDrawerBoxFitting, isStockBacked } from '../../domain/make/board-values';
import { materialZoneFields, resolveMaterials, withBoardFinish, withOwnBoardFinish } from '../../domain/materials/configured-materials';
import type { TargetZone } from '../../domain/materials/decor-types';
import { wardrobeBackThickness } from '../../domain/wardrobe/carcass';
import type { EditorState } from '../projects/editor-scene';

const BOARD_ZONES = Object.keys(materialZoneFields) as readonly TargetZone[];

export type BoardDecorCommandResult =
  | { readonly ok: true; readonly state: EditorState }
  | { readonly ok: false; readonly message?: string | undefined };

/**
 * Shared application-layer validation for board finish edits (`appearance-commands.ts` and `cabinet-piece-commands.ts`):
 * refuses a SKU the business does not offer (`offeredItem`: retired ones included) on all pieces, routes stock-backed pieces (and drawer/carcass stock-sensitive edits)
 * through `applyBoardMaterial`, and preserves legacy finish behavior for offered non-stock-backed edits.
 */
export function resolveCabinetBoardDecor(
  design: EditorState,
  group: string,
  id: string,
  items: ItemOffer,
  options: { readonly own?: boolean } = {},
): BoardDecorCommandResult {
  const zone = BOARD_ZONES.find(z => z === group);
  if (!zone) return { ok: false };
  const offer = offeredItem(items, 'materials', id);
  if (offer.ok === false) return { ok: false, message: offer.message };
  const chosen = offer.entry.item;
  const offered = items.offered('materials').map(entry => entry.item);
  const needsDrawerValidation = zone === 'drawers' && hasCarcass(design);
  if (needsDrawerValidation) {
    const { min, max } = parameterRange(design, 'drawerThickness');
    if (chosen.thicknessMm < min || chosen.thicknessMm > max) {
      return { ok: false, message: `drawerThickness ${chosen.thicknessMm} mm is outside ${min}–${max} mm` };
    }
  }
  const needsStockFlow = isStockBacked(design)
    || (zone === 'backing' && hasCarcass(design) && chosen.thicknessMm !== Math.round(wardrobeBackThickness(design) * 10))
    || (needsDrawerValidation && chosen.thicknessMm !== DEFAULT_BOARD_MM)
    || (zone === 'carcass' && hasCarcass(design) && hasDrawers(design)
      && !resolveMaterials(design).drawerDecorId && !chosen.allowedZones.includes('drawers'));
  if (!needsStockFlow) {
    const next = options.own
      ? withOwnBoardFinish(design, zone, id, chosen)
      : withBoardFinish(design, zone, id, chosen);
    return next ? { ok: true, state: next } : { ok: false };
  }
  const base = options.own
    ? { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } }
    : design;
  const result = applyBoardMaterial(base, zone, id, offered);
  if (result.ok === false) return { ok: false, message: result.message };
  return { ok: true, state: result.value };
}

/**
 * Validate and, when needed, resolve an offered drawer-compatible sibling before adding a drawer fitting
 * to a stock-backed cabinet whose carcass SKU is restricted to carcass.
 */
export function resolveDrawerStockForFitting(design: EditorState, kind: string): BoardDecorCommandResult {
  if (!isDrawerBoxFitting(kind) || !isStockBacked(design)) return { ok: true, state: design };
  const offered = activeCatalog().collections.get('materials').offered.map(entry => entry.item);
  const check = ensureDrawerStock(design, offered);
  if (check.ok === false) return { ok: false, message: check.message };
  return { ok: true, state: check.value };
}

/** Validate drawer stock when replacing a section or applying a layout proposal that may introduce drawers. */
export function resolveDrawerStockForItems(design: EditorState, items: readonly { readonly k: string }[]): BoardDecorCommandResult {
  const drawer = items.find(it => isDrawerBoxFitting(it.k));
  return drawer ? resolveDrawerStockForFitting(design, drawer.k) : { ok: true, state: design };
}
