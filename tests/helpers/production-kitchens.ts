import { createProject, type ProjectDocument } from '../../src/design/domain/project/project';

/**
 * Kitchen pieces as production (`main`) saved them before develop hung doors on the unit: `doors: 'none'`, no `fronts`,
 * the door a `cupboard` item's own (main's "Cupboard door": its door, with shelves inside that were never saved). Synthetic
 * designs in the shape of the saves production holds, never production data. Each item is written as main wrote it: the
 * canonical item where the layout put it (stacked from the bay's floor, or at its saved `y`), with its editor item.
 */
export interface SavedItem { readonly k: string; readonly h: number; readonly purpose: string; readonly y?: number; readonly hinge?: 'left' | 'right'; readonly shelves?: readonly unknown[] }
export interface SavedKitchen {
  readonly unit: 'base' | 'upper' | 'tall';
  readonly w: number; readonly h: number; readonly d: number;
  /** Each bay's items, from the floor up. */
  readonly bays: readonly (readonly SavedItem[])[];
  readonly plinthHeight?: number;
}

const STOCK = 1.8;
export const cupboard = (h: number, more: Partial<SavedItem> = {}): SavedItem => ({ k: 'cupboard', h, purpose: 'dishes', ...more });

/** One piece as main saved it. */
export function savedPiece(s: SavedKitchen, id = 'k/cabinet/1', index = 0) {
  const width = Math.round((s.w - (s.bays.length + 1) * STOCK) / s.bays.length * 1e4) / 1e4;
  return {
    id, name: 'K' + (index + 1), dimensions: { width: s.w, height: s.h, depth: s.d }, position: { x: index * 130, y: 0, z: 0 }, rotation: 0,
    finish: 'White', doors: 'none',
    materials: { carcassDecorId: 'egger-w1100-st9', frontDecorId: 'egger-w1100-st9', handleFinish: 'brushed_brass', internalAccessoryFinish: 'anodized_champagne', linkedDecors: true },
    ...(s.plinthHeight !== undefined ? { plinthHeight: s.plinthHeight } : {}),
    preferences: { needs: { short: 24, long: 6, pants: 12, folded: 30, shoes: 8, small: 30, handbags: 0 }, reach: 185, longDrop: 160, upper: 'fill',
      drawers: 'auto', allowLift: false, density: 'comfort', growth: 15, jackets: 6, coats: 2, accessible: false, budget: 900 },
    product: 'kitchen', unit: s.unit,
    editorLayout: { cabinetId: index + 1, weights: [100, 100, 100, 100, 100, 100], reachStd: 185, engaged: false, proposal: null },
    sections: s.bays.map((items, bay) => {
      let at = 0;
      return { id: `${id}/section/${bay}`, width, items: items.map((it, n) => {
        const y = it.y ?? at;
        at = y + it.h;
        const editorItem = { k: it.k, h: it.h, purpose: it.purpose, ...(it.y !== undefined ? { y: it.y } : {}), ...(it.hinge ? { hinge: it.hinge } : {}),
          ...(it.shelves ? { shelves: it.shelves } : {}) };
        return { id: `${id}/section/${bay}/item/${n}`, kind: it.k, purpose: it.purpose, width, height: it.h, x: 0, y: Math.round(y * 1e4) / 1e4,
          frontFacing: false, boxes: null, tiers: null, basketStyle: null, cargoMount: null, editorItem };
      }), dividers: [] };
    }),
  };
}

/** A project of these pieces as main saved it, side by side. */
export function savedProject(...pieces: SavedKitchen[]): ProjectDocument {
  return { ...createProject('k', 'K'), wardrobes: pieces.map((p, n) => savedPiece(p, `k/cabinet/${n + 1}`, n)) } as unknown as ProjectDocument;
}
