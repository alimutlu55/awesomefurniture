import type { FurnitureSet } from './furniture-set';

/** The platform's kitchens, pantries, home bars, laundries and garages: part of FURNITURE_SETS
 * (furniture-sets.ts), which says how a set is added. */
export const KITCHEN_AND_UTILITY_SETS = [
  {
    id: 'kitchen-straight', name: 'One-wall kitchen', description: 'Fridge, sink, dishwasher, oven and hob along one wall',
    category: 'kitchen', rooms: ['kitchen'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'fridge-tall' } } },
        { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        { piece: { kitchen: { unit: 'base', width: 80 } } },
        { piece: { kitchen: { unit: 'dishwasher' } } },
        { piece: { kitchen: { unit: 'oven-under' } } },
        { piece: { kitchen: { unit: 'drawers' } }, flex: true },
      ],
      tops: [{ piece: { kitchen: { unit: 'sink-top' } }, on: 2 }, { piece: { kitchen: { unit: 'hob-top' } }, on: 4 }],
      wall: [
        { piece: { kitchen: { unit: 'upper' } }, over: 1 },
        { piece: { kitchen: { unit: 'upper' } }, over: 2 },
        { piece: { kitchen: { unit: 'upper' } }, over: 3 },
        { piece: { kitchen: { unit: 'hood' } }, over: 4 },
        { piece: { kitchen: { unit: 'upper' } }, over: 5 },
      ],
    }],
  },
  {
    id: 'kitchen-l', name: 'L-shaped kitchen', description: 'A corner kitchen: the sink run on one wall, the cooking run round the corner',
    category: 'kitchen', rooms: ['kitchen'], shape: 'l',
    legs: [
      {
        floor: [
          { piece: { kitchen: { unit: 'corner' } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
          { piece: { kitchen: { unit: 'base', width: 80 } } },
          { piece: { kitchen: { unit: 'dishwasher' } } },
          { piece: { kitchen: { unit: 'fridge-tall' } } },
        ],
        tops: [{ piece: { kitchen: { unit: 'sink-top' } }, on: 2 }],
        wall: [
          { piece: { kitchen: { unit: 'upper' } }, over: 1 },
          { piece: { kitchen: { unit: 'upper' } }, over: 2 },
          { piece: { kitchen: { unit: 'upper' } }, over: 3 },
        ],
      },
      {
        turn: 'left',
        floor: [
          { piece: { kitchen: { unit: 'oven-under' } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        ],
        tops: [{ piece: { kitchen: { unit: 'hob-top' } }, on: 0 }],
        wall: [{ piece: { kitchen: { unit: 'hood' } }, over: 0 }, { piece: { kitchen: { unit: 'upper' } }, over: 1 }],
      },
    ],
  },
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
    id: 'kitchen-compact', name: 'Compact kitchen', description: 'Sink, oven and hob and an under-counter fridge on one short wall',
    category: 'kitchen', rooms: ['kitchen'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        { piece: { kitchen: { unit: 'base', width: 80 } } },
        { piece: { kitchen: { unit: 'oven-under' } } },
        { piece: { kitchen: { unit: 'fridge-under' } } },
      ],
      tops: [{ piece: { kitchen: { unit: 'sink-top' } }, on: 1 }, { piece: { kitchen: { unit: 'hob-top' } }, on: 2 }],
      wall: [
        { piece: { kitchen: { unit: 'upper' } }, over: 0 },
        { piece: { kitchen: { unit: 'upper' } }, over: 1 },
        { piece: { kitchen: { unit: 'hood' } }, over: 2 },
        { piece: { kitchen: { unit: 'upper' } }, over: 3 },
      ],
    }],
  },
  {
    id: 'kitchen-galley', name: 'Galley kitchen', description: 'Two facing runs: the sink side and the cooking side, an aisle between',
    category: 'kitchen', rooms: ['kitchen'], shape: 'galley',
    legs: [
      {
        floor: [
          { piece: { kitchen: { unit: 'fridge-tall' } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
          { piece: { kitchen: { unit: 'base', width: 80 } } },
          { piece: { kitchen: { unit: 'dishwasher' } } },
        ],
        tops: [{ piece: { kitchen: { unit: 'sink-top' } }, on: 2 }],
        wall: [
          { piece: { kitchen: { unit: 'upper' } }, over: 1 },
          { piece: { kitchen: { unit: 'upper' } }, over: 2 },
          { piece: { kitchen: { unit: 'upper' } }, over: 3 },
        ],
      },
      {
        turn: 'facing', aisle: 120,
        floor: [
          { piece: { kitchen: { unit: 'larder' } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
          { piece: { kitchen: { unit: 'oven-under' } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        ],
        tops: [{ piece: { kitchen: { unit: 'hob-top' } }, on: 2 }],
        wall: [
          { piece: { kitchen: { unit: 'upper' } }, over: 1 },
          { piece: { kitchen: { unit: 'hood' } }, over: 2 },
          { piece: { kitchen: { unit: 'upper' } }, over: 3 },
        ],
      },
    ],
  },
  {
    id: 'kitchen-island', name: 'Kitchen with island', description: 'Tall units and the hob on the wall, the sink and dishwasher in an island',
    category: 'kitchen', rooms: ['kitchen'], shape: 'island',
    legs: [
      {
        floor: [
          { piece: { kitchen: { unit: 'larder' } } },
          { piece: { kitchen: { unit: 'fridge-tall' } } },
          { piece: { kitchen: { unit: 'oven-tower' } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
          { piece: { kitchen: { unit: 'drawers', width: 80 } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        ],
        tops: [{ piece: { kitchen: { unit: 'hob-top' } }, on: 4 }],
        wall: [
          { piece: { kitchen: { unit: 'upper' } }, over: 3 },
          { piece: { kitchen: { unit: 'hood' } }, over: 4 },
          { piece: { kitchen: { unit: 'upper' } }, over: 5 },
        ],
      },
      {
        turn: 'facing', aisle: 110,
        floor: [
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
          { piece: { kitchen: { unit: 'base', width: 80 } } },
          { piece: { kitchen: { unit: 'dishwasher' } } },
          { piece: { kitchen: { unit: 'drawers' } }, flex: true },
        ],
        tops: [{ piece: { kitchen: { unit: 'sink-top' } }, on: 1 }],
      },
    ],
  },
  {
    id: 'pantry-wall', name: 'Pantry wall', description: 'Tall units floor to ceiling: two pantries, an oven tower and a fridge-freezer',
    category: 'kitchen', rooms: ['kitchen'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { kitchen: { unit: 'larder' } }, flex: true },
        { piece: { kitchen: { unit: 'oven-tower' } } },
        { piece: { kitchen: { unit: 'fridge-tall' } } },
        { piece: { kitchen: { unit: 'larder' } }, flex: true },
      ],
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
