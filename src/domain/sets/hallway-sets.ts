import type { FurnitureSet } from './furniture-set';
import { slot, storage, storageHung, wardrobe } from './set-pieces';

/**
 * The platform's hallway storage, one for each way an entrance is fitted (coats and shoes, a slim wall, a bench between
 * cupboards, open lockers, a drop zone, a bench with a coat cupboard): part of FURNITURE_SETS (furniture-sets.ts). Shallow
 * pieces for a narrow hall; a door beside a deeper piece hangs away from it.
 */
export const HALLWAY_SETS = [
  {
    id: 'hallway-coats-shoes', name: 'Coat cupboard and shoe cabinet', description: 'A narrow wardrobe for coats beside a shoe cabinet',
    category: 'shoe-cabinets', rooms: ['hallway'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(60, { long: 8 }), true), slot(storage('shoe-cabinet', { depth: 60 }))] }],
  },
  {
    id: 'hallway-slim', name: 'Slim hallway wall', description: 'Two shallow shoe cabinets side by side, for a narrow hall',
    category: 'shoe-cabinets', rooms: ['hallway'], shape: 'straight',
    legs: [{ floor: [slot(storage('shoe-cabinet'), true), slot(storageHung('shoe-cabinet', 'right'), true)] }],
  },
  {
    id: 'hallway-bench', name: 'Hallway bench and cupboards', description: 'A storage bench between two tall cupboards',
    category: 'benches', rooms: ['hallway'], shape: 'straight',
    legs: [{ floor: [slot(storageHung('tall-cupboard', 'right')), slot(storage('storage-bench'), true), slot(storage('tall-cupboard'))] }],
  },
  {
    id: 'hallway-lockers', name: 'Hallway lockers', description: 'Lockers for coats and bags beside a shoe cabinet',
    category: 'cupboards', rooms: ['hallway'], shape: 'straight',
    legs: [{ floor: [slot(storage('lockers'), true), slot(storage('shoe-cabinet', { depth: 55 }))] }],
  },
  {
    id: 'hallway-drop', name: 'Hallway drop zone', description: 'A sideboard to drop keys and post on, shelves over it, a tall cupboard beside',
    category: 'sideboards', rooms: ['hallway'], shape: 'straight',
    legs: [{
      floor: [slot(storage('sideboard', { width: 140, keeps: 'accessories' }), true), slot(storageHung('tall-cupboard', 'right'))],
      wall: [{ piece: storage('wall-shelves', { width: 100, keeps: 'accessories' }), at: 20 }],
    }],
  },
  {
    id: 'hallway-bench-cupboard', name: 'Bench with a coat cupboard', description: 'A coat cupboard beside a storage bench, shelves over the bench',
    category: 'benches', rooms: ['hallway'], shape: 'straight',
    legs: [{
      floor: [slot(wardrobe(100, { long: 8, short: 4 }), true), slot(storage('storage-bench'))],
      wall: [{ piece: storage('wall-shelves', { width: 120, keeps: 'accessories' }), over: 1 }],
    }],
  },
] as const satisfies readonly FurnitureSet[];
