import { offeredItem, type ItemOffer } from '../../../catalogue/domain/offered-item';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { ParameterLimits } from '../../../catalogue/domain/parameter-limits-port';
import { parameterRange } from '../../domain/construction/parameters';
import { DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import { applyBoardMaterial } from '../../domain/boards/board-stock-selection';
import { ensureDrawerStock } from '../../domain/make/drawer-stock';
import { hasCarcass, hasDrawers, isDrawerBoxFitting, isStockBacked } from '../../../catalogue/domain/make/board-values';
import { boardFinishZones, decorAllowedOnPiece, resolveMaterials, withBoardFinish, withOwnBoardFinish } from '../../../catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import { wardrobeBackThickness } from '../../domain/wardrobe/carcass';
import { createStockLimits } from './stock-limits';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

export type BoardDecorCommandResult =
  | { readonly ok: true; readonly state: EditorDesign }
  | { readonly ok: false; readonly message?: string | undefined };

/** A piece's board finishes changed under the studio's items and the business's limits. */
export function createBoardFinishes({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createBoardFinishes');
  const { stockLimitRefusal } = createStockLimits({ studioCtx });

  /**
   * Shared application-layer validation for board finish edits (`appearance-commands.ts` and `cabinet-piece-commands.ts`):
   * refuses a SKU the business does not offer (`offeredItem`: retired ones included) on all pieces, routes stock-backed pieces (and drawer/carcass stock-sensitive edits)
   * through `applyBoardMaterial`, and preserves legacy finish behavior for offered non-stock-backed edits. Either way the
   * result keeps to the business's limit on every stock thickness it changes (`stockLimitRefusal`, B77).
   */
  function resolveCabinetBoardDecor(
    design: EditorDesign,
    group: string,
    id: string,
    items: ItemOffer,
    limits: Pick<ParameterLimits, 'refusal'>, options: { readonly own?: boolean } = {},
  ): BoardDecorCommandResult {
    const result = chooseBoardDecor(design, group, id, items, options);
    if (result.ok === false) return result;
    const refusal = stockLimitRefusal(limits, design, result.state);
    return refusal ? { ok: false, message: refusal.message } : result;
  }

  function chooseBoardDecor(
    design: EditorDesign, group: string, id: string, items: ItemOffer, options: { readonly own?: boolean },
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
      const { min, max } = parameterRange(studioCtx, design, 'drawerThickness');
      if (chosen.thicknessMm < min || chosen.thicknessMm > max) {
        return { ok: false, message: `drawerThickness ${chosen.thicknessMm} mm is outside ${min}–${max} mm` };
      }
    }
    const needsStockFlow = isStockBacked(design)
      || (zone === 'backing' && hasCarcass(design) && chosen.thicknessMm !== Math.round(wardrobeBackThickness(studioCtx, design) * 10))
      || (needsDrawerValidation && chosen.thicknessMm !== DEFAULT_BOARD_MM)
      || (zone === 'carcass' && hasCarcass(design) && hasDrawers(design)
        && !resolveMaterials(design).drawerDecorId && !chosen.allowedZones.includes('drawers'));
    if (!needsStockFlow) {
      const next = options.own
        ? withOwnBoardFinish(studioCtx, design, zone, id, chosen)
        : withBoardFinish(studioCtx, design, zone, id, chosen);
      return next ? { ok: true, state: next } : { ok: false };
    }
    const base = options.own
      ? { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } }
      : design;
    const result = applyBoardMaterial(studioCtx, base, zone, id, offered);
    if (result.ok === false) return { ok: false, message: result.message };
    return { ok: true, state: result.value };
  }

  /**
   * Validate and, when needed, resolve an offered drawer-compatible sibling before adding a drawer fitting
   * to a stock-backed cabinet whose carcass SKU is restricted to carcass. The sibling can change the drawer boxes'
   * thickness (to 18 mm when the family has none at today's), so it keeps to the business's limit (B77). `offered`: the
   * materials the business offers, from the caller (B78), as `applyBoardMaterial` takes them.
   */
  function resolveDrawerStockForFitting(
    design: EditorDesign, kind: string, limits: Pick<ParameterLimits, 'refusal'>, offered: readonly BoardDecorSKU[],
  ): BoardDecorCommandResult {
    if (!isDrawerBoxFitting(kind) || !isStockBacked(design)) return { ok: true, state: design };
    const check = ensureDrawerStock(studioCtx, design, offered);
    if (check.ok === false) return { ok: false, message: check.message };
    const refusal = stockLimitRefusal(limits, design, check.value);
    return refusal ? { ok: false, message: refusal.message } : { ok: true, state: check.value };
  }

  /** Validate drawer stock when replacing a section or applying a layout proposal that may introduce drawers. */
  function resolveDrawerStockForItems(
    design: EditorDesign, items: readonly { readonly k: string }[], limits: Pick<ParameterLimits, 'refusal'>, offered: readonly BoardDecorSKU[],
  ): BoardDecorCommandResult {
    const drawer = items.find(it => isDrawerBoxFitting(it.k));
    return drawer ? resolveDrawerStockForFitting(design, drawer.k, limits, offered) : { ok: true, state: design };
  }
  return { resolveCabinetBoardDecor, resolveDrawerStockForFitting, resolveDrawerStockForItems };
}
