import type { ConfiguredMaterialsState } from '../materials/configured-materials';
import type { BoardDecorSKU } from '../materials/decor-types';
import { stocksOf } from '../materials/material-stocks';
import { BOTTOM_THICKNESS } from './drawer-bottom';

/**
 * A piece's backing board and its drawers' bottom stock, saved together (B72). The bottom is cut from the backing's
 * family at the bottom's thickness, in the backing zone: the first such stock among `items` (`stocksOf` order), the
 * items the writer chooses from (the business's offered materials in a command, `context.materials` in a parameter's
 * assign, the installed known ones where a writer has nothing else). Absent when the family has none, so the bottom
 * then follows the backing itself, as before. A stock added or retired later never moves the saved one (D3).
 *
 * The only writer of `backingDecorId` (`backing-writers.test.ts` reads the sources).
 */
export function withBacking(materials: ConfiguredMaterialsState, backing: BoardDecorSKU, items: readonly BoardDecorSKU[]): ConfiguredMaterialsState {
  const bottomMm = Math.round(BOTTOM_THICKNESS * 10);
  const pool = items.some(item => item.id === backing.id) ? items : [backing, ...items];
  const bottom = stocksOf(pool, backing.id, 'backing').find(item => item.thicknessMm === bottomMm);
  const { drawerBottomDecorId: _bottom, ...rest } = materials;
  return { ...rest, backingDecorId: backing.id, ...(bottom ? { drawerBottomDecorId: bottom.id } : {}) };
}
