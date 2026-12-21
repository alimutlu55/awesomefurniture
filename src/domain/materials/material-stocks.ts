import { knownDecors } from './decor-catalog';
import type { BoardDecorSKU, TargetZone } from './decor-types';

import type { StudioContext } from '../catalog/studio-context';
export const sameBoardStock = (a: BoardDecorSKU, b: BoardDecorSKU) =>
  a.manufacturer === b.manufacturer && a.code === b.code && a.surfaceStructure === b.surfaceStructure;

/**
 * Every stock of the board identified by `id` (itself included), optionally filtered to one zone and sorted by
 * thickness. Stocks of one board share manufacturer, code and surface structure.
 */
export function stocksOf(items: readonly BoardDecorSKU[], id: string, zone?: TargetZone): BoardDecorSKU[] {
  const target = items.find(item => item.id === id);
  if (!target) return [];
  return items
    .filter(item => sameBoardStock(item, target) && (zone === undefined || item.allowedZones.includes(zone)))
    .sort((a, b) => a.thicknessMm - b.thicknessMm);
}

/** The stock of the board `id` at `thicknessMm` in `zone`, itself or a sibling, among the installed catalog's materials
 * (else the platform's); undefined when the board is not made in that thickness for that zone. */
export function stockAt(studioCtx: StudioContext, id: string, thicknessMm: number, zone: TargetZone): BoardDecorSKU | undefined {
  return stocksOf(knownDecors(studioCtx), id, zone).find(item => item.thicknessMm === thicknessMm);
}
