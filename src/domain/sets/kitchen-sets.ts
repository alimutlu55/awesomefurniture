import type { FurnitureSet } from './furniture-set';
import { closed, hung, over, slot, top, unit } from './set-pieces';

/**
 * The platform's kitchens, one for each way a kitchen is laid out (one wall, tall units, compact, L, U, galley, tall wall,
 * island, peninsula): part of FURNITURE_SETS (furniture-sets.ts). Each one as a kitchen designer draws it: the fridge,
 * sink and hob apart with worktop between them (the work triangle), a hood over every hob, an oven in every kitchen,
 * cupboards closed with doors, corners turned by a corner unit, and drawers no wider than their runners carry.
 */
export const KITCHEN_SETS = [
  {
    id: 'kitchen-straight', name: 'One-wall kitchen', description: 'Fridge, sink, dishwasher, oven and hob along one wall',
    category: 'kitchen', rooms: ['kitchen'], shape: 'straight',
    legs: [{
      floor: [slot(unit('fridge')), slot(unit('drawers'), true), slot(closed('base', { width: 80 })), slot(unit('dishwasher')),
        slot(unit('oven-under')), slot(unit('drawers'), true)],
      tops: [top('sink-top', 2), top('hob-top', 4)],
      wall: [over(hung('upper', 'right'), 1), over(closed('upper'), 2), over(closed('upper'), 3), over(unit('hood'), 4), over(closed('upper'), 5)],
    }],
  },
  {
    id: 'kitchen-straight-tall', name: 'One wall with tall units', description: 'A fridge and an oven tower at one end, the sink and the hob along the worktop',
    category: 'kitchen', rooms: ['kitchen'], shape: 'straight',
    legs: [{
      floor: [slot(unit('fridge')), slot(closed('oven-tower')), slot(unit('drawers'), true), slot(closed('base', { width: 80 })),
        slot(unit('dishwasher')), slot(unit('drawers')), slot(closed('base'), true)],
      tops: [top('sink-top', 3), top('hob-top', 5)],
      wall: [over(hung('upper', 'right'), 2), over(closed('upper'), 3), over(closed('upper'), 4), over(unit('hood'), 5), over(closed('upper'), 6)],
    }],
  },
  {
    id: 'kitchen-compact', name: 'Compact kitchen', description: 'An under-counter fridge, a sink, an oven and a hob on one short wall, worktop between sink and hob',
    category: 'kitchen', rooms: ['kitchen'], shape: 'straight',
    legs: [{
      floor: [slot(unit('fridge-under')), slot(closed('base')), slot(unit('drawers', { width: 40 })), slot(unit('oven-under')),
        slot(unit('drawers'), true)],
      tops: [top('sink-top', 1, 50), top('hob-top', 3)],
      wall: [over(hung('upper', 'right'), 0), over(closed('upper'), 1), over(closed('upper'), 2), over(unit('hood'), 3), over(closed('upper'), 4)],
    }],
  },
  {
    id: 'kitchen-l', name: 'L-shaped kitchen', description: 'The sink under the window on one wall, the hob and the fridge round the corner',
    category: 'kitchen', rooms: ['kitchen'], shape: 'l',
    legs: [
      {
        floor: [slot(unit('corner')), slot(unit('drawers'), true), slot(closed('base', { width: 80 })), slot(unit('dishwasher')),
          slot(closed('base'), true)],
        tops: [top('sink-top', 2)],
        wall: [over(closed('upper'), 4)],
      },
      {
        turn: 'left',
        floor: [slot(unit('drawers'), true), slot(unit('oven-under')), slot(unit('drawers')), slot(unit('fridge'))],
        tops: [top('hob-top', 1)],
        wall: [over(closed('upper'), 0), over(unit('hood'), 1), over(hung('upper', 'right'), 2)],
      },
    ],
  },
  {
    id: 'kitchen-l-tall', name: 'L-shaped kitchen with a tall wall', description: 'A fridge, an oven tower and a pantry by the sink run, the hob round the corner',
    category: 'kitchen', rooms: ['kitchen'], shape: 'l',
    legs: [
      {
        floor: [slot(unit('fridge')), slot(closed('oven-tower')), slot(closed('larder')), slot(unit('drawers'), true),
          slot(closed('base', { width: 80 })), slot(unit('dishwasher')), slot(unit('corner'))],
        tops: [top('sink-top', 4)],
        wall: [over(hung('upper', 'right'), 3), over(closed('upper'), 4), over(closed('upper'), 5)],
      },
      {
        turn: 'right',
        floor: [slot(unit('drawers'), true), slot(unit('drawers')), slot(closed('base'), true)],
        tops: [top('hob-top', 1)],
        wall: [over(closed('upper'), 0), over(unit('hood'), 1), over(closed('upper'), 2)],
      },
    ],
  },
  {
    id: 'kitchen-u', name: 'U-shaped kitchen', description: 'Three walls of worktop: the sink in the middle, the hob on one side, the fridge on the other',
    category: 'kitchen', rooms: ['kitchen'], shape: 'u',
    legs: [
      {
        floor: [slot(unit('corner')), slot(unit('drawers'), true), slot(closed('base', { width: 80 })), slot(unit('dishwasher')), slot(unit('corner'))],
        tops: [top('sink-top', 2)],
        wall: [over(closed('upper'), 1), over(closed('upper'), 3)],
      },
      {
        turn: 'left',
        floor: [slot(unit('drawers'), true), slot(unit('oven-under')), slot(unit('drawers'), true)],
        tops: [top('hob-top', 1)],
        wall: [over(closed('upper'), 0), over(unit('hood'), 1), over(closed('upper'), 2)],
      },
      {
        turn: 'right',
        floor: [slot(unit('drawers'), true), slot(unit('fridge'))],
        wall: [over(closed('upper'), 0)],
      },
    ],
  },
  {
    id: 'kitchen-galley', name: 'Galley kitchen', description: 'Two facing runs: the fridge and the sink on one side, the ovens and the hob on the other',
    category: 'kitchen', rooms: ['kitchen'], shape: 'galley',
    legs: [
      {
        floor: [slot(unit('fridge')), slot(unit('drawers'), true), slot(closed('base', { width: 80 })), slot(unit('dishwasher')), slot(closed('base'), true)],
        tops: [top('sink-top', 2)],
        wall: [over(hung('upper', 'right'), 1), over(closed('upper'), 2), over(closed('upper'), 3), over(closed('upper'), 4)],
      },
      {
        turn: 'facing', aisle: 120,
        floor: [slot(hung('oven-tower', 'right')), slot(closed('larder')), slot(unit('drawers'), true), slot(unit('drawers')), slot(closed('base'), true)],
        tops: [top('hob-top', 3)],
        wall: [over(hung('upper', 'right'), 2), over(unit('hood'), 3), over(closed('upper'), 4)],
      },
    ],
  },
  {
    id: 'pantry-wall', name: 'Tall wall with pantry', description: 'A fridge, a pantry, an oven tower and a tall cupboard, a breakfast niche between them',
    category: 'kitchen', rooms: ['kitchen'], shape: 'straight',
    legs: [{
      floor: [slot(unit('fridge')), slot(closed('larder'), true), slot(unit('drawers')), slot(closed('oven-tower')), slot(closed('tall'), true)],
      wall: [over(unit('shelf', { width: 60 }), 2)],
    }],
  },
  {
    id: 'kitchen-island', name: 'Kitchen with island', description: 'Tall units and the hob on the wall, the sink and the dishwasher in an island',
    category: 'kitchen', rooms: ['kitchen'], shape: 'island',
    legs: [
      {
        floor: [slot(closed('larder')), slot(unit('fridge')), slot(closed('oven-tower')), slot(unit('drawers')), slot(unit('drawers')),
          slot(closed('base'), true)],
        tops: [top('hob-top', 4)],
        wall: [over(hung('upper', 'right'), 3), over(unit('hood'), 4), over(closed('upper'), 5)],
      },
      {
        turn: 'facing', aisle: 110,
        floor: [slot(unit('drawers'), true), slot(closed('base', { width: 80 })), slot(unit('dishwasher')), slot(closed('base'), true)],
        tops: [top('sink-top', 1)],
      },
    ],
  },
  {
    id: 'kitchen-peninsula', name: 'Kitchen with a peninsula', description: 'The cooking and the sink along the wall, a peninsula run out from the corner',
    category: 'kitchen', rooms: ['kitchen'], shape: 'l',
    legs: [
      {
        floor: [slot(unit('fridge')), slot(unit('drawers'), true), slot(unit('oven-under')), slot(unit('drawers'), true),
          slot(closed('base', { width: 80 })), slot(unit('dishwasher')), slot(unit('corner'))],
        tops: [top('hob-top', 2), top('sink-top', 4)],
        wall: [over(hung('upper', 'right'), 1), over(unit('hood'), 2), over(closed('upper'), 3)],
      },
      { turn: 'right', floor: [slot(unit('drawers')), slot(hung('base', 'right'))] },
    ],
  },
] as const satisfies readonly FurnitureSet[];
