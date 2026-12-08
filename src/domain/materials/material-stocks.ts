import type { BoardDecorSKU, TargetZone } from './decor-types';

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
