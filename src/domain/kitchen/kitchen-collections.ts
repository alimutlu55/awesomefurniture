import { defineCollection } from '../catalog/collection-registry';
import { KITCHEN_PRESETS } from './kitchen-design';
import { KITCHEN_UNITS } from './kitchen-units';

export const KITCHEN_UNITS_COLLECTION = defineCollection({
  key: 'kitchen-units', label: 'Kitchen unit types',
  items: () => KITCHEN_UNITS,
  idOf: unit => unit.key, labelOf: unit => unit.name,
});

export const KITCHEN_PRESETS_COLLECTION = defineCollection({
  key: 'kitchen-presets', label: 'Kitchen presets',
  items: () => KITCHEN_PRESETS,
  idOf: preset => preset.key, labelOf: preset => preset.name,
});
