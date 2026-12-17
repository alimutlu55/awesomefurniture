import type { FurnitureSet } from './furniture-set';

/**
 * The platform's furniture sets. THIS IS THE ONLY PLACE TO ADD ONE: append an entry, then state it in every profile
 * (`npm run profile -- adopt|decline furniture-sets.<id>`, B91). Each piece is a catalog item a business already offers
 * or declines, so a set shows only where every piece of it is offered (furniture-offer.ts). Widths left out are the
 * pieces' own starting widths; a flex piece takes a share of a longer leg.
 */
export const FURNITURE_SETS = [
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
    id: 'wardrobe-wall', name: 'Wardrobe wall', description: 'Two fitted wardrobes side by side, planned for a couple\'s clothes',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{
      floor: [
        { piece: { wardrobe: { width: 120, for: { short: 14, long: 4, folded: 12 }, doors: 'hinged' } }, flex: true },
        { piece: { wardrobe: { width: 120, for: { short: 10, pants: 8, folded: 10 }, doors: 'hinged' } }, flex: true },
      ],
    }],
  },
] as const satisfies readonly FurnitureSet[];

export type FurnitureSetId = typeof FURNITURE_SETS[number]['id'];

/** A platform set by id. */
export const furnitureSet = (id: string): FurnitureSet | undefined => (FURNITURE_SETS as readonly FurnitureSet[]).find(set => set.id === id);
