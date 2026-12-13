import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import type { ItemKind } from '../wardrobe/wardrobe';
import { fitting, startingPurpose } from '../wardrobe/fittings';
import { fittingHeightsOf } from '../wardrobe/fitting-size-values';
import { DEFAULT_BOARD_MM } from '../make/board-stock';
import { plinthOf } from '../wardrobe/carcass';
import { kitchenUnit, type KitchenUnitKey } from './kitchen-units';
import type { Purpose } from '../wardrobe/purposes';

/**
 * How a kitchen unit's one opening is filled: its fittings sharing the inside height in proportion, from the floor up,
 * and a door on what their own fronts leave. Read by the preset builder (furniture/preset-builder.ts) and the kitchen
 * unit's own edits.
 */

/** Clear height inside a unit, between its bottom and top boards. */
export const kitchenInside = (h: number, unitKey: KitchenUnitKey = 'base', plinthHeight?: number, panelThickness = DEFAULT_BOARD_MM / 10) =>
  Math.round((h - plinthOf({ product: 'kitchen', unit: unitKey, plinthHeight }) - 2 * panelThickness) * 100) / 100;

/** A fitting's lowest and highest height: the registry's for a new unit (a kitchen unit's, where its entry gives them: a
 * drawer's), or a piece's own (`fittingHeightsOf`). */
export type HeightClamp = (kind: string) => { readonly min: number; readonly max: number };
export const registryHeights: HeightClamp = kind => fittingHeightsOf({ unit: 'base' }, kind);

/** Items that share `height` in proportion to their parts, rounded so they fill it exactly, each held to `clamp`. */
export function shareHeight(parts: readonly (readonly [string, number] | readonly [string, number, Purpose])[], height: number, clamp: HeightClamp = registryHeights, keeps?: Purpose): EditorItem[] {
  const total = parts.reduce((s, [, share]) => s + share, 0);
  let used = 0;
  return parts.map(([k, share, own], i) => {
    const h = i === parts.length - 1 ? Math.round((height - used) * 100) / 100 : Math.round(height * share / total * 100) / 100;
    used += h;
    const { min, max } = clamp(k);
    const def = fitting(k)!, purposes: readonly Purpose[] = def.purposes;
    return { k: k as ItemKind, h: Math.max(min, Math.min(max, h)), purpose: keeps && purposes.includes(keeps) ? keeps : own ?? startingPurpose(k, true) };
  });
}

