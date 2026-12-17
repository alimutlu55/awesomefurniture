import type { FurnitureSet } from './furniture-set';

/** The platform's wardrobes, living and dining storage, walk-ins, hallways, offices, kids' rooms,
 * bathrooms and under the stairs: part of FURNITURE_SETS
 * (furniture-sets.ts), which says how a set is added. */
export const ROOM_STORAGE_SETS = [
  {
    id: 'wardrobe-wall', name: 'Wardrobe wall', description: 'Two fitted wardrobes side by side, planned for a couple\'s clothes',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { wardrobe: { width: 120, for: { short: 14, long: 4, folded: 12 }, doors: 'hinged' } }, flex: true },
        { piece: { wardrobe: { width: 120, for: { short: 10, long: 2, folded: 10, shoes: 8 }, doors: 'hinged' } }, flex: true },
      ],
    }],
  },
  {
    id: 'wardrobe-chest', name: 'Wardrobe and chest of drawers', description: 'A fitted wardrobe with a chest of drawers beside it',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { wardrobe: { width: 150, for: { short: 16, long: 4, folded: 10 }, doors: 'hinged' } }, flex: true },
        { piece: { storage: { piece: 'chest' } } },
      ],
    }],
  },
  {
    id: 'window-seat-bookcases', name: 'Window seat with bookcases', description: 'A seat with drawers under a window, a bookcase either side',
    category: 'benches', rooms: ['bedroom', 'living', 'kids'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'bookcase' } } },
        { piece: { storage: { piece: 'window-seat' } }, flex: true },
        { piece: { storage: { piece: 'bookcase' } } },
      ],
    }],
  },
  {
    id: 'media-wall', name: 'Media wall', description: 'A TV unit between two bookcases with cupboards',
    category: 'sideboards', rooms: ['living'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'bookcase-cupboard' } } },
        { piece: { storage: { piece: 'tv-unit' } }, flex: true },
        { piece: { storage: { piece: 'bookcase-cupboard' } } },
      ],
    }],
  },
  {
    id: 'bookcase-wall', name: 'Bookcase wall', description: 'Three bookcases side by side, cupboards in the middle one',
    category: 'bookcases', rooms: ['living', 'office'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'bookcase' } }, flex: true },
        { piece: { storage: { piece: 'bookcase-cupboard' } }, flex: true },
        { piece: { storage: { piece: 'bookcase' } }, flex: true },
      ],
    }],
  },
  {
    id: 'tv-unit-shelves', name: 'TV unit with wall shelves', description: 'A low TV unit, open shelves hung either side of the screen',
    category: 'sideboards', rooms: ['living', 'bedroom'], shape: 'straight',
    legs: [{
      floor: [{ piece: { storage: { piece: 'tv-unit', width: 200 } } }],
      wall: [{ piece: { storage: { piece: 'wall-shelves', width: 50 } }, at: 0 }, { piece: { storage: { piece: 'wall-shelves', width: 50 } }, at: 150 }],
    }],
  },
  {
    id: 'sideboard-display', name: 'Sideboard and display cabinets', description: 'A sideboard between two glass-fronted display cabinets',
    category: 'display-cabinets', rooms: ['living', 'dining'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'display-cabinet' } } },
        { piece: { storage: { piece: 'sideboard' } }, flex: true },
        { piece: { storage: { piece: 'display-cabinet' } } },
      ],
    }],
  },
  {
    id: 'dining-drinks', name: 'Sideboard and drinks cabinet', description: 'A drinks cabinet with glass doors beside a sideboard',
    category: 'display-cabinets', rooms: ['dining'], shape: 'straight',
    legs: [{ floor: [{ piece: { storage: { piece: 'drinks-cabinet' } } }, { piece: { storage: { piece: 'sideboard' } }, flex: true }] }],
  },
  {
    id: 'walk-in-wall', name: 'Walk-in, one wall', description: 'Long hanging, drawers, double hanging and shoes along one wall',
    category: 'dressings', rooms: ['dressing', 'bedroom'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'dressing-hanging' } } },
        { piece: { storage: { piece: 'dressing-drawers' } } },
        { piece: { storage: { piece: 'dressing-double' } } },
        { piece: { storage: { piece: 'dressing-shoes' } } },
      ],
    }],
  },
  {
    id: 'walk-in-l', name: 'Walk-in, L-shaped', description: 'Open units round a corner, the corner left open to reach both',
    category: 'dressings', rooms: ['dressing'], shape: 'l',
    legs: [
      {
        clear: [60, 0],
        floor: [
          { piece: { storage: { piece: 'dressing-hanging' } } },
          { piece: { storage: { piece: 'dressing-drawers' } } },
          { piece: { storage: { piece: 'dressing-double' } } },
        ],
      },
      { turn: 'left', floor: [{ piece: { storage: { piece: 'dressing-double' } } }, { piece: { storage: { piece: 'dressing-shoes' } } }] },
    ],
  },
  {
    id: 'walk-in-u', name: 'Walk-in, U-shaped', description: 'Open units on three walls, both corners left open',
    category: 'dressings', rooms: ['dressing'], shape: 'u',
    legs: [
      { clear: [60, 60], floor: [{ piece: { storage: { piece: 'dressing-double' } } }] },
      { turn: 'left', floor: [{ piece: { storage: { piece: 'dressing-hanging' } } }, { piece: { storage: { piece: 'dressing-shoes' } } }] },
      { turn: 'right', floor: [{ piece: { storage: { piece: 'dressing-hanging' } } }, { piece: { storage: { piece: 'dressing-drawers' } } }] },
    ],
  },
  {
    id: 'hallway-coats-shoes', name: 'Coat cupboard and shoe cabinet', description: 'A narrow wardrobe for coats beside a shoe cabinet',
    category: 'shoe-cabinets', rooms: ['hallway'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { wardrobe: { width: 60, for: { long: 8 }, doors: 'hinged' } } },
        { piece: { storage: { piece: 'shoe-cabinet' } }, flex: true },
      ],
    }],
  },
  {
    id: 'hallway-bench', name: 'Hallway bench and cupboards', description: 'A storage bench between two tall cupboards',
    category: 'benches', rooms: ['hallway'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'tall-cupboard' } } },
        { piece: { storage: { piece: 'storage-bench' } }, flex: true },
        { piece: { storage: { piece: 'tall-cupboard' } } },
      ],
    }],
  },
  {
    id: 'hallway-lockers', name: 'Hallway lockers', description: 'Lockers for coats and bags beside a shoe cabinet',
    category: 'cupboards', rooms: ['hallway'], shape: 'straight',
    legs: [{ floor: [{ piece: { storage: { piece: 'lockers' } }, flex: true }, { piece: { storage: { piece: 'shoe-cabinet' } } }] }],
  },
  {
    id: 'office-desk-wall', name: 'Desk wall', description: 'A desk between two bookcases, shelves on the wall over it',
    category: 'desks', rooms: ['office'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'bookcase' } } },
        { piece: { storage: { piece: 'desk' } }, flex: true },
        { piece: { storage: { piece: 'bookcase' } } },
      ],
      wall: [
        { piece: { storage: { piece: 'wall-shelves', width: 70 } }, at: 80 },
        { piece: { storage: { piece: 'wall-shelves', width: 70 } }, at: 150 },
      ],
    }],
  },
  {
    id: 'office-desk-cupboards', name: 'Desk with tall cupboards', description: 'A desk between two tall cupboards, a wall cupboard over it',
    category: 'desks', rooms: ['office', 'bedroom'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { storage: { piece: 'tall-cupboard' } } },
        { piece: { storage: { piece: 'desk' } }, flex: true },
        { piece: { storage: { piece: 'tall-cupboard' } } },
      ],
      wall: [{ piece: { storage: { piece: 'wall-cupboard' } }, at: 90 }],
    }],
  },
  {
    id: 'kids-wardrobe-toys', name: 'Kids\' wardrobe and toy storage', description: 'A wardrobe for a child\'s clothes beside low toy cubbies',
    category: 'kids-storage', rooms: ['kids'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { wardrobe: { width: 100, for: { short: 20, folded: 20, shoes: 6 }, doors: 'hinged' } } },
        { piece: { storage: { piece: 'toy-storage' } }, flex: true },
      ],
    }],
  },
  {
    id: 'kids-study', name: 'Study corner', description: 'A desk and a bookcase, shelves over the desk',
    category: 'desks', rooms: ['kids', 'office'], shape: 'straight',
    legs: [{
      floor: [{ piece: { storage: { piece: 'desk', width: 120 } } }, { piece: { storage: { piece: 'bookcase' } } }],
      wall: [{ piece: { storage: { piece: 'wall-shelves' } }, at: 20 }],
    }],
  },
  {
    id: 'nursery', name: 'Nursery', description: 'A changing unit with shelves over it, a small wardrobe beside',
    category: 'kids-storage', rooms: ['kids'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { wardrobe: { width: 100, for: { short: 24, folded: 20 }, doors: 'hinged' } } },
        { piece: { storage: { piece: 'changing-unit' } } },
        { piece: { storage: { piece: 'toy-storage' } }, flex: true },
      ],
      wall: [{ piece: { storage: { piece: 'wall-shelves' } }, over: 1 }],
    }],
  },
  {
    id: 'bathroom-storage', name: 'Bathroom cabinets', description: 'A tall cabinet hung beside the basin, a mirror cabinet over it',
    category: 'bathroom-cabinets', rooms: ['bathroom'], shape: 'straight',
    legs: [{
      floor: [{ piece: { storage: { piece: 'bathroom-tall' } } }],
      wall: [{ piece: { storage: { piece: 'mirror-cabinet' } }, at: 50 }],
    }],
  },
  {
    id: 'under-stairs', name: 'Under-stairs cupboard', description: 'A wardrobe shaped to the stairs over it, its inside planned by Auto design',
    category: 'wardrobe', rooms: ['under-stairs', 'hallway'], shape: 'straight',
    legs: [{ floor: [{ piece: { wardrobe: { width: 240, shape: 'under-stairs', doors: 'hinged' } } }] }],
  },
] as const satisfies readonly FurnitureSet[];
