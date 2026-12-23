import type { TargetZone } from '../../../design/domain/wardrobe/material-choices';
import { findDecor, knownDecors } from './decor-catalog';
import type { BoardDecorSKU } from './decor-types';

import type { StudioContext } from '../studio-context';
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

/**
 * The stock a part `thicknessMm` thick of the board `id` is cut from: that board where it is this thick, else its stock in
 * this thickness (`stockAt`). A board not made in it keeps its own name: the part is still that board to the person.
 */
export function boardStock(studioCtx: StudioContext, id: string, thicknessMm: number): string {
  return findDecor(studioCtx, id)?.thicknessMm === thicknessMm ? id : stockAt(studioCtx, id, thicknessMm, 'carcass')?.id ?? id;
}

/** A board for drawer boxes alone, thin and with its layers showing (birch plywood): never for a front, a drawer's own
 * included. */
export const forBoxesAlone = (sku: Pick<BoardDecorSKU, 'plies' | 'allowedZones'>): boolean =>
  !!sku.plies && sku.allowedZones.every(zone => zone === 'drawers');

/** The boards to choose among: each once. A stock that is only another thickness of a board in the list (`stockOf`) is
 * left out, since the part decides the thickness. */
export function boardChoices<T extends Pick<BoardDecorSKU, 'id' | 'stockOf'>>(items: readonly T[]): T[] {
  const ids = new Set(items.map(item => item.id));
  return items.filter(item => !item.stockOf || !ids.has(item.stockOf));
}

/** The board a piece's saved finish `id` is a thickness of: what a list of finishes marks as chosen. */
export const chosenBoard = (studioCtx: StudioContext, id: string): string => findDecor(studioCtx, id)?.stockOf ?? id;
