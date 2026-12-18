import type { FurnitureSet } from './furniture-set';
import { closed, ends, hung, over, slot, storage, top, unit } from './set-pieces';

/**
 * The platform's dining and bar storage, one for each way it is fitted: a bar wall, a coffee station, a sideboard
 * between display cabinets, a bar for an alcove, a corner bar, a drinks wall: part of FURNITURE_SETS
 * (furniture-sets.ts), which says how a set is added. Every cupboard comes closed; pieces side by side share a depth so
 * a door opens clear of its neighbour.
 */
export const DINING_SETS = [
  {
    id: 'home-bar', name: 'Home bar', description: 'A bar sink, a wine cooler and drawers, an open shelf and cupboards above',
    category: 'kitchen', rooms: ['dining', 'living'], shape: 'straight',
    legs: [{
      floor: [slot(unit('drawers', ends('left')), true), slot(unit('wine-cooler', { width: 60 })), slot(closed('base', { width: 80, ...ends('right') }))],
      tops: [top('sink-top', 2, 60)],
      wall: [over(unit('shelf'), 0), over(closed('upper'), 1), over(closed('upper', { width: 80, ...ends('right') }), 2)],
    }],
  },
  {
    id: 'coffee-station', name: 'Coffee station', description: 'A pantry, a drawer unit and a cupboard under a wall cupboard and an open shelf',
    category: 'kitchen', rooms: ['kitchen', 'dining'], shape: 'straight',
    legs: [{
      floor: [slot(closed('larder', ends('left', 'right'))), slot(unit('drawers')), slot(closed('base', ends('right')), true)],
      wall: [over(hung('upper', 'right'), 1), over(unit('shelf'), 2)],
    }],
  },
  {
    id: 'dining-drinks', name: 'Sideboard and drinks cabinet', description: 'A drinks cabinet with glass doors beside a sideboard',
    category: 'display-cabinets', rooms: ['dining'], shape: 'straight',
    legs: [{ floor: [slot(storage('drinks-cabinet', { depth: 40 })), slot(storage('sideboard', { depth: 40 }), true)] }],
  },
  {
    id: 'sideboard-hutch', name: 'Sideboard between display cabinets', description: 'A long sideboard for plates and linen between two glass display cabinets',
    category: 'sideboards', rooms: ['dining', 'living'], shape: 'straight',
    legs: [{ floor: [slot(storage('display-cabinet')), slot(storage('sideboard', { depth: 40, width: 160 }), true), slot(storage('display-cabinet'))] }],
  },
  {
    id: 'bar-alcove', name: 'Bar for an alcove', description: 'A wine cooler and a drawer unit under a worktop, open shelves for glasses over them',
    category: 'kitchen', rooms: ['dining', 'living'], shape: 'straight',
    legs: [{
      floor: [slot(unit('wine-cooler', { width: 60, ...ends('left') })), slot(unit('drawers', ends('right')), true)],
      wall: [over(unit('shelf'), 0), over(unit('shelf'), 1)],
    }],
  },
  {
    id: 'bar-corner', name: 'Corner bar', description: 'A bar round a corner: a wine cooler, a sink and drawers, a bar-height counter to stand at round the corner',
    category: 'kitchen', rooms: ['dining', 'living'], shape: 'l',
    legs: [
      {
        floor: [slot(unit('wine-cooler', { width: 60, ...ends('left') })), slot(closed('base', { width: 80 }), true), slot(unit('drawers', ends('right')))],
        tops: [top('sink-top', 1, 60)],
        wall: [over(unit('shelf'), 0), over(unit('shelf'), 1)],
      },
      { turn: 'left', clear: [60, 0], floor: [slot(closed('bar-counter', { width: 120, ...ends('left', 'right') }), true)] },
    ],
  },
  {
    id: 'drinks-wall', name: 'Drinks wall', description: 'A drinks cabinet between two glass display cabinets, for bottles and glasses',
    category: 'display-cabinets', rooms: ['dining', 'living'], shape: 'straight',
    legs: [{ floor: [slot(storage('display-cabinet')), slot(storage('drinks-cabinet', { depth: 40 }), true), slot(storage('display-cabinet'))] }],
  },
] as const satisfies readonly FurnitureSet[];
