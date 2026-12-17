import type { FurnitureSet } from './furniture-set';

/** The platform's laundries, garages, home bars, coffee stations and linen cupboards: part of FURNITURE_SETS
 * (furniture-sets.ts), which says how a set is added. */
export const UTILITY_SETS = [
  {
    id: 'laundry-wall', name: 'Laundry wall', description: 'Washer and dryer stacked, a laundry sink, baskets and a cleaning cupboard',
    category: 'laundry', rooms: ['laundry'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'laundry-tower' } } },
        { piece: { kitchen: { unit: 'base', width: 80 } } },
        { piece: { kitchen: { unit: 'laundry-baskets' } }, flex: true },
        { piece: { kitchen: { unit: 'laundry-cleaning' } } },
      ],
      tops: [{ piece: { kitchen: { unit: 'laundry-sink' } }, on: 1 }],
      wall: [{ piece: { kitchen: { unit: 'laundry-wall' } }, over: 1 }, { piece: { kitchen: { unit: 'laundry-wall' } }, over: 2 }],
    }],
  },
  {
    id: 'coffee-station', name: 'Coffee station', description: 'A pantry, a drawer unit and a cupboard under a wall cupboard and an open shelf',
    category: 'kitchen', rooms: ['kitchen', 'dining'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'larder' } } },
        { piece: { kitchen: { unit: 'drawers' } } },
        { piece: { kitchen: { unit: 'base' } }, flex: true },
      ],
      wall: [{ piece: { kitchen: { unit: 'upper' } }, over: 1 }, { piece: { kitchen: { unit: 'shelf' } }, over: 2 }],
    }],
  },
  {
    id: 'home-bar', name: 'Home bar', description: 'A bar sink, a drinks fridge and drawers, glass shelves and cupboards above',
    category: 'kitchen', rooms: ['dining', 'living'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        { piece: { kitchen: { unit: 'fridge-under' } } },
        { piece: { kitchen: { unit: 'base', width: 80 } } },
      ],
      tops: [{ piece: { kitchen: { unit: 'sink-top' } }, on: 2 }],
      wall: [
        { piece: { kitchen: { unit: 'shelf' } }, over: 0 },
        { piece: { kitchen: { unit: 'upper' } }, over: 1 },
        { piece: { kitchen: { unit: 'upper' } }, over: 2 },
      ],
    }],
  },
  {
    id: 'garage-workbench', name: 'Garage cabinets and workbench', description: 'Two tall cupboards and a worktop on base units, wall cupboards above',
    category: 'kitchen', rooms: ['garage'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'tall' } } },
        { piece: { kitchen: { unit: 'tall' } } },
        { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        { piece: { kitchen: { unit: 'base' } }, flex: true },
      ],
      wall: [{ piece: { kitchen: { unit: 'upper' } }, over: 2 }, { piece: { kitchen: { unit: 'upper' } }, over: 3 }],
    }],
  },
  {
    id: 'garage-lockers', name: 'Garage lockers', description: 'Lockers for coats and kit beside a tall cupboard for tools',
    category: 'cupboards', rooms: ['garage', 'hallway'], shape: 'straight',
    legs: [{ floor: [{ piece: { storage: { piece: 'lockers' } }, flex: true }, { piece: { storage: { piece: 'tall-cupboard' } } }] }],
  },
  {
    id: 'laundry-side', name: 'Side-by-side laundry', description: 'Washer and dryer under a worktop, baskets and a cleaning cupboard',
    category: 'laundry', rooms: ['laundry', 'garage'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'laundry-washer' } } },
        { piece: { kitchen: { unit: 'laundry-dryer' } } },
        { piece: { kitchen: { unit: 'laundry-baskets' } }, flex: true },
        { piece: { kitchen: { unit: 'laundry-cleaning' } } },
      ],
      wall: [
        { piece: { kitchen: { unit: 'laundry-wall' } }, over: 0 },
        { piece: { kitchen: { unit: 'laundry-wall' } }, over: 1 },
        { piece: { kitchen: { unit: 'laundry-wall' } }, over: 2 },
      ],
    }],
  },
  {
    id: 'linen-cupboards', name: 'Linen cupboards', description: 'Three tall cupboards of shelves for linen, towels and cleaning things',
    category: 'cupboards', rooms: ['laundry', 'hallway', 'bathroom'], shape: 'straight',
    legs: [{ floor: [0, 1, 2].map(() => ({ piece: { storage: { piece: 'tall-cupboard' } }, flex: true }) as const) }],
  },
] as const satisfies readonly FurnitureSet[];
