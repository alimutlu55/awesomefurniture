import type { FurnitureSet } from './furniture-set';
import { closed, ends, hung, over, slot, storage, storageHung, unit, wardrobe } from './set-pieces';

/** The laundry sink on the worktop of floor slot `on`, with worktop left beside it where that ends at a tall cupboard. */
const sinkOn = (on: number, width: number) => ({ piece: unit('laundry-sink', { width }), on });

/**
 * The platform's laundries (stacked, side by side, L-shaped, a cupboard, with coats), garages (workbench, a tall wall,
 * high cupboards over the car, a drop zone, a sports wall) and linen cupboards: part of FURNITURE_SETS
 * (furniture-sets.ts), which says how a set is added. A laundry sink stands on a base cabinet under the worktop, every
 * cupboard comes closed, and a door beside a tall unit hangs away from it.
 */
export const UTILITY_SETS = [
  {
    id: 'laundry-wall', name: 'Laundry wall', description: 'Washer and dryer stacked, a laundry sink, baskets and a cleaning cupboard',
    category: 'laundry', rooms: ['laundry'], shape: 'straight',
    legs: [{
      floor: [slot(unit('laundry-tower', ends('left', 'right'))), slot(hung('base', 'right', { width: 80 })), slot(unit('laundry-baskets'), true),
        slot(hung('laundry-cleaning', 'right', ends('left', 'right')))],
      tops: [sinkOn(1, 70)],
      wall: [over(hung('laundry-wall', 'right', { width: 60 }), 1), over(hung('laundry-wall', 'left', { width: 60 }), 2)],
    }],
  },
  {
    id: 'laundry-side', name: 'Side-by-side laundry', description: 'Washer and dryer under a worktop, baskets and a cleaning cupboard',
    category: 'laundry', rooms: ['laundry', 'garage'], shape: 'straight',
    legs: [{
      floor: [slot(unit('laundry-washer', ends('left'))), slot(unit('laundry-dryer')), slot(unit('laundry-baskets'), true),
        slot(hung('laundry-cleaning', 'right', ends('left', 'right')))],
      wall: [over(hung('laundry-wall', 'right', ends('left')), 0), over(closed('laundry-wall'), 1), over(hung('laundry-wall', 'left', { width: 60 }), 2)],
    }],
  },
  {
    id: 'laundry-l', name: 'L-shaped laundry', description: 'Washer, dryer, a sink and baskets under a worktop, the tower and a cleaning cupboard round the corner',
    category: 'laundry', rooms: ['laundry'], shape: 'l',
    legs: [
      {
        floor: [slot(unit('laundry-washer', ends('left'))), slot(unit('laundry-dryer')), slot(hung('base', 'right')), slot(unit('laundry-baskets')),
          slot(closed('base', ends('right')), true)],
        tops: [sinkOn(2, 60)],
        wall: [over(hung('laundry-wall', 'right', ends('left')), 0), over(closed('laundry-wall', ends('right')), 1)],
      },
      { turn: 'left', clear: [60, 0], floor: [slot(unit('laundry-tower', ends('right'))), slot(hung('laundry-cleaning', 'right', ends('left')))] },
    ],
  },
  {
    id: 'laundry-cupboard', name: 'Laundry cupboard', description: 'The washer and dryer stacked beside a cleaning cupboard, for a cupboard or a bathroom',
    category: 'laundry', rooms: ['laundry', 'bathroom', 'hallway'], shape: 'straight',
    legs: [{ floor: [slot(unit('laundry-tower', ends('left'))), slot(closed('laundry-cleaning', ends('right')))] }],
  },
  {
    id: 'laundry-mudroom', name: 'Laundry with a coat cupboard', description: 'Washer, dryer and a sink under a worktop beside a cupboard for coats and boots',
    category: 'laundry', rooms: ['laundry', 'hallway'], shape: 'straight',
    legs: [{
      floor: [slot(unit('laundry-washer', ends('left'))), slot(unit('laundry-dryer')), slot(hung('base', 'left')), slot(wardrobe(100, { long: 6, shoes: 8 }), true)],
      tops: [sinkOn(2, 50)],
      wall: [over(hung('laundry-wall', 'right', ends('left')), 0), over(closed('laundry-wall', ends('right')), 1)],
    }],
  },
  {
    id: 'linen-cupboards', name: 'Linen cupboards', description: 'Three tall cupboards of shelves for linen, towels and cleaning things',
    category: 'cupboards', rooms: ['laundry', 'hallway', 'bathroom'], shape: 'straight',
    legs: [{ floor: [0, 1, 2].map(() => slot(storage('tall-cupboard'), true)) }],
  },
  {
    id: 'garage-workbench', name: 'Garage cabinets and workbench', description: 'Two tall cupboards and a worktop on drawers and a cupboard, wall cupboards above',
    category: 'kitchen', rooms: ['garage'], shape: 'straight',
    legs: [{
      floor: [slot(closed('tall', ends('left'))), slot(closed('tall', ends('right'))), slot(unit('drawers'), true), slot(closed('base', ends('right')), true)],
      wall: [over(hung('upper', 'right'), 2), over(closed('upper', ends('right')), 3)],
    }],
  },
  {
    id: 'garage-tall', name: 'Garage tall cupboard wall', description: 'A wall of tall cupboards, floor to ceiling, for tools, garden things and sports kit',
    category: 'cupboards', rooms: ['garage'], shape: 'straight',
    legs: [{ floor: [0, 1, 2, 3].map(k => slot(closed('tall', k === 0 ? ends('left') : k === 3 ? ends('right') : {}), true)) }],
  },
  {
    id: 'garage-high', name: 'Garage high cupboards', description: 'Cupboards hung high on the wall, the floor under them clear for the car',
    category: 'cupboards', rooms: ['garage'], shape: 'straight',
    legs: [{
      floor: [{ open: [240, 400], flex: true }],
      wall: [0, 60, 120, 180].map(at => ({ piece: closed('upper'), at })),
    }],
  },
  {
    id: 'garage-lockers', name: 'Garage lockers', description: 'Lockers for coats and kit beside a tall cupboard for tools',
    category: 'cupboards', rooms: ['garage', 'hallway'], shape: 'straight',
    legs: [{ floor: [slot(storage('lockers'), true), slot(storage('tall-cupboard', { depth: 55 }))] }],
  },
  {
    id: 'garage-drop', name: 'Garage drop zone', description: 'Lockers, a bench to sit on and a tall cupboard, by the door into the house',
    category: 'benches', rooms: ['garage', 'hallway'], shape: 'straight',
    legs: [{ floor: [slot(storage('lockers'), true), slot(storage('storage-bench')), slot(storage('tall-cupboard'))] }],
  },
  {
    id: 'garage-sports', name: 'Garage sports wall', description: 'Open shelves for boxes, balls and boots between two tall cupboards',
    category: 'bookcases', rooms: ['garage'], shape: 'straight',
    legs: [{ floor: [slot(storageHung('tall-cupboard', 'right')), ...[0, 1].map(() => slot(storage('bookcase', { depth: 45, keeps: 'accessories' }), true)),
      slot(storage('tall-cupboard'))] }],
  },
] as const satisfies readonly FurnitureSet[];
