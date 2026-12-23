import type { ItemOf } from '../../../../catalogue/domain/collection-items';
import { defineCollection } from '../../../../catalogue/domain/collection-registry';
import { SHAPE_TEMPLATES } from './shape-templates';

/**
 * The wardrobe shapes a business offers (B24): the templates a new wardrobe can start from. `room`, the shape that
 * follows a ceiling, is the code's own and never a template, so it is not an item. Saved designs keep every known
 * shape: the codecs compile the ids until a business can add shapes of its own.
 */
export const WARDROBE_SHAPES_COLLECTION = defineCollection({
  key: 'wardrobe-shapes', label: 'Wardrobe shapes',
  items: () => SHAPE_TEMPLATES,
  idOf: template => template.id, labelOf: template => template.name,
  renamable: true,
});

declare module '../../../../catalogue/domain/collection-items' {
  interface CollectionItems {
    'wardrobe-shapes': ItemOf<typeof WARDROBE_SHAPES_COLLECTION>;
  }
}
