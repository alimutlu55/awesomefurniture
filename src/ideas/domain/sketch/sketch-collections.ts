import type { ItemOf } from '../../../catalogue/domain/collection-items';
import { defineCollection } from '../../../catalogue/domain/collection-registry';
import { SKETCH_CATALOG } from './sketch-catalog';

/** The ready-made sketches a business offers in Sketch's "Start from" (B23). Their ids and names are the catalogue's. */
export const SKETCH_TEMPLATES_COLLECTION = defineCollection({
  key: 'sketch-templates', label: 'Ready-made sketches',
  items: () => SKETCH_CATALOG,
  idOf: template => template.id, labelOf: template => template.name,
});

declare module '../../../catalogue/domain/collection-items' {
  interface CollectionItems {
    'sketch-templates': ItemOf<typeof SKETCH_TEMPLATES_COLLECTION>;
  }
}
