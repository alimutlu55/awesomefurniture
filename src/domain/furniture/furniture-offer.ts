import type { CatalogPort } from '../catalog/catalog-port';
import type { CollectionEntry } from '../catalog/collection-registry';
import { createPresetDesign } from '../wardrobe/default-design';
import type { ShapeTemplate } from '../wardrobe/shape/shape-templates';
import { FURNITURE, furnitureKind, type FurnitureKind, type FurnitureModule } from './furniture';
import { categoryAncestors, furnitureCategory, type FurnitureCategory, type ROOMS } from './furniture-taxonomy';
import { PIECE_PRESETS, piecePreset } from './piece-presets';

/**
 * What a business offers for making a new piece (B24): its furniture kinds, the categories and rooms the Add sheet files
 * them under, and the wardrobe shapes, with the business's own names. Only places that **create** a piece read it (the
 * Add sheet, the toolbar's `new`, starter links, the first piece of a session, the welcome). Everything else works on
 * every known kind and shape, so a saved design of a kind no longer offered still opens and edits.
 */
export interface FurnitureOffer {
  /** Offered kinds, offered categories, rooms and shapes, in registry order, with the business's labels. */
  readonly kinds: readonly CollectionEntry<FurnitureModule>[];
  readonly categories: readonly CollectionEntry<FurnitureCategory>[];
  readonly rooms: readonly CollectionEntry<typeof ROOMS[number]>[];
  readonly shapes: readonly CollectionEntry<ShapeTemplate>[];
  /** The offered categories that hold an offered kind's module or a preset of an offered kind: the Add sheet's tiles. */
  readonly tiles: readonly CollectionEntry<FurnitureCategory>[];
  /** The kind a session with nothing in it starts with: the first offered. */
  readonly firstKind: FurnitureKind;
  offersKind(kind: string): boolean;
  offersShape(id: string): boolean;
  /** Whether a storage piece preset's kind is offered (which presets are offered is B23's). */
  offersPreset(id: string): boolean;
  /** The tiles shown under a room filter: every tile for `all`, else those filed in that room. */
  tilesIn(room: string): readonly CollectionEntry<FurnitureCategory>[];
  /** The label a category is shown with, offered or not: the business's name, else the registry's. */
  categoryLabel(id: string): string;
  /** Where a category sits, root first, each named through `categoryLabel`. */
  categoryPath(id: string): readonly string[];
}

const presetKind = (id: string): FurnitureKind | undefined => {
  const preset = piecePreset(id);
  return preset ? furnitureKind(createPresetDesign(preset.id)) : undefined;
};

export function furnitureOffer(port: Pick<CatalogPort, 'offered' | 'known'>): FurnitureOffer {
  const kinds = port.offered('furniture-kinds'), categories = port.offered('furniture-categories');
  const rooms = port.offered('rooms'), shapes = port.offered('wardrobe-shapes');
  const kindIds = new Set<string>(kinds.map(entry => entry.id)), shapeIds = new Set(shapes.map(entry => entry.id));
  const offersKind = (kind: string) => kindIds.has(kind);
  const offersPreset = (id: string) => { const kind = presetKind(id); return kind !== undefined && offersKind(kind); };
  const held = new Set<string>([
    ...kinds.map(entry => entry.item.category),
    ...PIECE_PRESETS.filter(preset => offersPreset(preset.id)).map(preset => preset.category),
  ]);
  const tiles = Object.freeze(categories.filter(entry => held.has(entry.id)));
  // Known, not offered: a parent the business does not offer still carries its name.
  const labels = new Map(port.known('furniture-categories').map(entry => [entry.id, entry.label] as const));
  const categoryLabel = (id: string) => labels.get(id) ?? furnitureCategory(id)?.label ?? id;
  return Object.freeze({
    kinds, categories, rooms, shapes, tiles,
    firstKind: kinds[0]?.item.key ?? FURNITURE[0]!.key,
    offersKind,
    offersShape: (id: string) => shapeIds.has(id),
    offersPreset,
    tilesIn: (room: string) => room === 'all' ? tiles : tiles.filter(entry => (entry.item.rooms as readonly string[]).includes(room)),
    categoryLabel,
    categoryPath: (id: string) => categoryAncestors(id).map(categoryLabel),
  });
}
