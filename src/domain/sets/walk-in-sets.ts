import type { FurnitureSet } from './furniture-set';
import { slot, storage, wardrobe } from './set-pieces';

const HANGING = slot(storage('dressing-hanging')), DOUBLE = slot(storage('dressing-double')), DRAWERS = slot(storage('dressing-drawers'));
const SHOES = slot(storage('dressing-shoes'));

/**
 * The platform's walk-in dressing rooms, one for each way a walk-in is laid out (one wall, L, U, galley, with a dressing
 * table, under a sloped ceiling): part of FURNITURE_SETS (furniture-sets.ts). Open units with no doors, so a corner
 * between two runs is left open, never blind, and an aisle is kept wide enough to dress in.
 */
export const WALK_IN_SETS = [
  {
    id: 'walk-in-wall', name: 'Walk-in, one wall', description: 'Long hanging, drawers, double hanging and shoes along one wall',
    category: 'dressings', rooms: ['dressing', 'bedroom'], shape: 'straight',
    legs: [{ floor: [HANGING, DRAWERS, DOUBLE, SHOES] }],
  },
  {
    id: 'walk-in-l', name: 'Walk-in, L-shaped', description: 'Open units round a corner, the corner left open to reach both',
    category: 'dressings', rooms: ['dressing'], shape: 'l',
    legs: [{ clear: [60, 0], floor: [HANGING, DRAWERS, DOUBLE] }, { turn: 'left', floor: [DOUBLE, SHOES] }],
  },
  {
    id: 'walk-in-u', name: 'Walk-in, U-shaped', description: 'Open units on three walls, both corners left open',
    category: 'dressings', rooms: ['dressing'], shape: 'u',
    legs: [
      { clear: [60, 60], floor: [DOUBLE] },
      { turn: 'left', floor: [HANGING, SHOES] },
      { turn: 'right', floor: [HANGING, DRAWERS] },
    ],
  },
  {
    id: 'walk-in-galley', name: 'Walk-in, galley', description: 'Two facing runs of open units with a dressing aisle between them',
    category: 'dressings', rooms: ['dressing'], shape: 'galley',
    legs: [{ floor: [HANGING, DRAWERS, DOUBLE] }, { turn: 'facing', aisle: 100, floor: [DOUBLE, SHOES, HANGING] }],
  },
  {
    id: 'walk-in-dressing', name: 'Walk-in with a dressing table', description: 'Open units on one wall, a dressing table with drawers round the corner',
    category: 'dressings', rooms: ['dressing', 'bedroom'], shape: 'l',
    legs: [{ clear: [60, 0], floor: [HANGING, DRAWERS, DOUBLE] }, { turn: 'left', floor: [slot(storage('desk', { width: 120 })), SHOES] }],
  },
  {
    id: 'walk-in-open-wardrobes', name: 'Open wardrobes', description: 'Two open wardrobes planned by Auto design, their tops following a sloped ceiling',
    category: 'dressings', rooms: ['dressing', 'bedroom'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(140, { short: 14, long: 4, folded: 12 }, 'none'), true), slot(wardrobe(140, { short: 10, folded: 12, shoes: 10 }, 'none'), true)] }],
  },
] as const satisfies readonly FurnitureSet[];
