import type { FurnitureSet } from './furniture-set';
import { slot, storage } from './set-pieces';

/**
 * The platform's living-room storage, one for each way a living-room wall is furnished (a low TV unit, a storage wall
 * round the TV, alcove units, a bookcase wall, a sideboard between display cabinets, a TV unit with a sideboard): part
 * of FURNITURE_SETS (furniture-sets.ts). A door beside a deeper piece hangs away from it, so it opens clear.
 */
export const LIVING_SETS = [
  {
    id: 'tv-unit-shelves', name: 'TV unit with wall shelves', description: 'A low TV unit, open shelves hung either side of the screen',
    category: 'sideboards', rooms: ['living', 'bedroom'], shape: 'straight',
    legs: [{
      floor: [slot(storage('tv-unit', { width: 200 }))],
      wall: [{ piece: storage('wall-shelves', { width: 50 }), at: 0 }, { piece: storage('wall-shelves', { width: 50 }), at: 150 }],
    }],
  },
  {
    id: 'media-wall', name: 'Media wall', description: 'A TV unit between two bookcases with cupboards',
    category: 'sideboards', rooms: ['living'], shape: 'straight',
    legs: [{ floor: [slot(storage('bookcase-cupboard')), slot(storage('tv-unit', { depth: 35 }), true), slot(storage('bookcase-cupboard'))] }],
  },
  {
    id: 'alcove-units', name: 'Alcove units', description: 'Cupboards with shelves above in each alcove either side of a chimney breast',
    category: 'bookcases', rooms: ['living', 'dining', 'bedroom'], shape: 'straight',
    legs: [{ floor: [slot(storage('bookcase-cupboard'), true), { open: [40, 40] }, slot(storage('bookcase-cupboard'), true)] }],
  },
  {
    id: 'window-seat-bookcases', name: 'Window seat with bookcases', description: 'A seat with drawers under a window, a bookcase either side',
    category: 'benches', rooms: ['bedroom', 'living', 'kids'], shape: 'straight',
    legs: [{ floor: [slot(storage('bookcase')), slot(storage('window-seat'), true), slot(storage('bookcase'))] }],
  },
  {
    id: 'bookcase-wall', name: 'Bookcase wall', description: 'Three bookcases side by side, cupboards in the middle one',
    category: 'bookcases', rooms: ['living', 'office'], shape: 'straight',
    legs: [{ floor: [slot(storage('bookcase'), true), slot(storage('bookcase-cupboard'), true), slot(storage('bookcase'), true)] }],
  },
  {
    id: 'sideboard-display', name: 'Sideboard and display cabinets', description: 'A sideboard between two glass-fronted display cabinets',
    category: 'display-cabinets', rooms: ['living', 'dining'], shape: 'straight',
    legs: [{ floor: [slot(storage('display-cabinet')), slot(storage('sideboard', { depth: 40 }), true), slot(storage('display-cabinet'))] }],
  },
  {
    id: 'tv-sideboard', name: 'TV unit and sideboard', description: 'A long low TV unit and a sideboard beside it, wall shelves over the sideboard',
    category: 'sideboards', rooms: ['living'], shape: 'straight',
    legs: [{
      floor: [slot(storage('sideboard', { width: 120 }), true), slot(storage('tv-unit'))],
      wall: [{ piece: storage('wall-shelves', { width: 100 }), at: 10 }],
    }],
  },
] as const satisfies readonly FurnitureSet[];
