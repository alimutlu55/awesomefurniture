import { defineCollection } from '../catalog/collection-registry';
import { FURNITURE } from './furniture';
import { PIECE_PRESETS } from './piece-presets';
import { FURNITURE_CATEGORIES, ROOMS } from './furniture-taxonomy';

export const PIECE_PRESETS_COLLECTION = defineCollection({
  key: 'piece-presets', label: 'Storage pieces',
  items: () => PIECE_PRESETS,
  idOf: preset => preset.id, labelOf: preset => preset.name,
});

export const FURNITURE_KINDS_COLLECTION = defineCollection({
  key: 'furniture-kinds', label: 'Furniture kinds',
  items: () => FURNITURE,
  idOf: module => module.key, labelOf: module => module.label,
});

export const FURNITURE_CATEGORIES_COLLECTION = defineCollection({
  key: 'furniture-categories', label: 'Furniture categories',
  items: () => FURNITURE_CATEGORIES,
  idOf: category => category.id, labelOf: category => category.label,
  renamable: true,
});

export const ROOMS_COLLECTION = defineCollection({
  key: 'rooms', label: 'Rooms',
  items: () => ROOMS,
  idOf: room => room.key, labelOf: room => room.label,
  renamable: true,
});
