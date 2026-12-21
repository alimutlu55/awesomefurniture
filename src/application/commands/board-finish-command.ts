import { offeredItem, type ItemOffer } from '../../domain/catalog/offered-item';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { parameterRange } from '../../domain/construction/parameters';
import { DEFAULT_BOARD_MM } from '../../domain/make/board-stock';
import { applyBoardMaterial, ensureDrawerStock } from '../../domain/make/board-stock-selection';
import { hasCarcass, hasDrawers, isDrawerBoxFitting, isStockBacked } from '../../domain/make/board-values';
import { boardFinishZones, decorAllowedOnPiece, resolveMaterials, withBoardFinish, withOwnBoardFinish } from '../../domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../domain/materials/decor-types';
import { wardrobeBackThickness } from '../../domain/wardrobe/carcass';
import type { EditorState } from '../projects/editor-scene';
import { stockLimitRefusal } from './stock-limits';
import type { KnownItems } from '../../domain/catalog/known-items';

export type BoardDecorCommandResult =
  | { readonly ok: true; readonly state: EditorState }
  | { readonly ok: false; readonly message?: string | undefined };

/**
 * Shared application-layer validation for board finish edits (`appearance-commands.ts` and `cabinet-piece-commands.ts`):
 * refuses a SKU the business does not offer (`offeredItem`: retired ones included) on all pieces, routes stock-backed pieces (and drawer/carcass stock-sensitive edits)
 * through `applyBoardMaterial`, and preserves legacy finish behavior for offered non-stock-backed edits. Either way the
 * result keeps to the business's limit on every stock thickness it changes (`stockLimitRefusal`, B77).
 */
export function resolveCabinetBoardDecor(
  design: EditorState,
  group: string,
  id: string,
  items: ItemOffer,
  limits: Pick<ParameterLimits, 'refusal'>,
  known: KnownItems, options: { readonly own?: boolean } = {},
): BoardDecorCommandResult {
  const result = chooseBoardDecor(design, group, id, items, options, known);
  if (result.ok === false) return result;
  const refusal = stockLimitRefusal(limits, design, result.state, known);
  return refusal ? { ok: false, message: refusal.message } : result;
}

function chooseBoardDecor(
  design: EditorState, group: string, id: string, items: ItemOffer, options: { readonly own?: boolean }, known: KnownItems,
): BoardDecorCommandResult {
  const zone = boardFinishZones(design).find(z => z === group);
  if (!zone) return { ok: false };
  const offer = offeredItem(items, 'materials', id);
  if (offer.ok === false) return { ok: false, message: offer.message };
  const chosen = offer.entry.item;
  if (!decorAllowedOnPiece(design, zone, chosen)) return { ok: false };
  const offered = items.offered('materials').map(entry => entry.item);
  const needsDrawerValidation = zone === 'drawers' && hasCarcass(design);
  if (needsDrawerValidation) {
    const { min, max } = parameterRange(design, 'drawerThickness', known);
    if (chosen.thicknessMm < min || chosen.thicknessMm > max) {
      return { ok: false, message: `drawerThickness ${chosen.thicknessMm} mm is outside ${min}–${max} mm` };
    }
  }
  const needsStockFlow = isStockBacked(design)
    || (zone === 'backing' && hasCarcass(design) && chosen.thicknessMm !== Math.round(wardrobeBackThickness(design, known) * 10))
    || (needsDrawerValidation && chosen.thicknessMm !== DEFAULT_BOARD_MM)
    || (zone === 'carcass' && hasCarcass(design) && hasDrawers(design)
      && !resolveMaterials(design).drawerDecorId && !chosen.allowedZones.includes('drawers'));
  if (!needsStockFlow) {
    const next = options.own
      ? withOwnBoardFinish(design, zone, id, known, chosen)
      : withBoardFinish(design, zone, id, known, chosen);
    return next ? { ok: true, state: next } : { ok: false };
  }
  const base = options.own
    ? { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } }
    : design;
  const result = applyBoardMaterial(base, zone, id, offered, known);
  if (result.ok === false) return { ok: false, message: result.message };
  return { ok: true, state: result.value };
}

/**
 * Validate and, when needed, resolve an offered drawer-compatible sibling before adding a drawer fitting
 * to a stock-backed cabinet whose carcass SKU is restricted to carcass. The sibling can change the drawer boxes'
 * thickness (to 18 mm when the family has none at today's), so it keeps to the business's limit (B77). `offered`: the
 * materials the business offers, from the caller (B78), as `applyBoardMaterial` takes them.
 */
export function resolveDrawerStockForFitting(
  design: EditorState, kind: string, limits: Pick<ParameterLimits, 'refusal'>, offered: readonly BoardDecorSKU[], known: KnownItems,
): BoardDecorCommandResult {
  if (!isDrawerBoxFitting(kind) || !isStockBacked(design)) return { ok: true, state: design };
  const check = ensureDrawerStock(design, offered, known);
  if (check.ok === false) return { ok: false, message: check.message };
  const refusal = stockLimitRefusal(limits, design, check.value, known);
  return refusal ? { ok: false, message: refusal.message } : { ok: true, state: check.value };
}

/** Validate drawer stock when replacing a section or applying a layout proposal that may introduce drawers. */
export function resolveDrawerStockForItems(
  design: EditorState, items: readonly { readonly k: string }[], limits: Pick<ParameterLimits, 'refusal'>, offered: readonly BoardDecorSKU[], known: KnownItems,
): BoardDecorCommandResult {
  const drawer = items.find(it => isDrawerBoxFitting(it.k));
  return drawer ? resolveDrawerStockForFitting(design, drawer.k, limits, offered, known) : { ok: true, state: design };
}
