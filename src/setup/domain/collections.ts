import { collectionRegistry, type Collection } from '../../catalogue/domain/collection-registry';
import type { CollectionItems } from '../../catalogue/domain/collection-items';
import { ACCESSORY_FINISHES_COLLECTION, HANDLE_FINISHES_COLLECTION, MATERIAL_FAMILIES_COLLECTION, MATERIALS } from '../../catalogue/domain/materials/material-collections';
import {
  FITTINGS_COLLECTION, FRONT_OVERLAYS_COLLECTION, FRONT_STYLES_COLLECTION, HANDLES_COLLECTION, HINGES_COLLECTION, SLIDING_SYSTEMS_COLLECTION,
  PANEL_LAYOUTS_COLLECTION, SLIDING_LEAF_BUILDS_COLLECTION,
} from '../../furniture/domain/wardrobe/front-collections';
import { HOB_KINDS_COLLECTION, KITCHEN_PRESETS_COLLECTION, KITCHEN_UNITS_COLLECTION } from '../../furniture/domain/kitchen/kitchen-collections';
import {
  FURNITURE_CATEGORIES_COLLECTION, FURNITURE_KINDS_COLLECTION, PIECE_PRESETS_COLLECTION, ROOMS_COLLECTION,
} from '../../furniture/domain/furniture-collections';
import { WARDROBE_SHAPES_COLLECTION } from '../../furniture/domain/wardrobe/shape/shape-collections';
import { SKETCH_TEMPLATES_COLLECTION } from '../../ideas/domain/sketch/sketch-collections';
import { HARDWARE_COLLECTIONS } from '../../catalogue/domain/hardware/hardware-collections';
import { FURNITURE_SETS_COLLECTION } from '../../spec/domain/sets/set-collections';
import { ROOM_TEMPLATES_COLLECTION } from '../../ideas/domain/rooms/room-collections';

/**
 * Every library a business could narrow or extend, in a stable order. The entries live next to the registries they
 * read; add one to its file and to this list. Nothing in the app reads this yet:
 * the business profile (B03), the catalog (B04) and the pickers (B18-B24) will.
 */
export const { COLLECTIONS, collection } = collectionRegistry([
  MATERIALS, HANDLE_FINISHES_COLLECTION, ACCESSORY_FINISHES_COLLECTION, FRONT_STYLES_COLLECTION, FRONT_OVERLAYS_COLLECTION,
  HANDLES_COLLECTION, HINGES_COLLECTION, SLIDING_SYSTEMS_COLLECTION, FITTINGS_COLLECTION, KITCHEN_UNITS_COLLECTION,
  KITCHEN_PRESETS_COLLECTION, PIECE_PRESETS_COLLECTION, FURNITURE_KINDS_COLLECTION, FURNITURE_CATEGORIES_COLLECTION, ROOMS_COLLECTION,
  WARDROBE_SHAPES_COLLECTION, SKETCH_TEMPLATES_COLLECTION,
  MATERIAL_FAMILIES_COLLECTION,
  SLIDING_LEAF_BUILDS_COLLECTION, PANEL_LAYOUTS_COLLECTION,
  ...HARDWARE_COLLECTIONS,
  FURNITURE_SETS_COLLECTION, ROOM_TEMPLATES_COLLECTION, HOB_KINDS_COLLECTION,
] as const);

/** Every collection of the list has its line in `CollectionItems`, with its own item type: a new one without does not compile. */
type Named = { [Key in keyof CollectionItems]: Collection<CollectionItems[Key], Key & string> }[keyof CollectionItems];
COLLECTIONS satisfies readonly Named[];
