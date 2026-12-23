import type { FurnitureSet } from './furniture-set';
import { slot, storage, storageHung, wardrobe } from './set-pieces';

/** A wardrobe shaped to the stairs over it, its inside planned by Auto design for what it holds. */
const stairs = (holds: Parameters<typeof wardrobe>[1], doors: 'hinged' | 'none', width = 240) =>
  ({ wardrobe: { width, shape: 'under-stairs', doors, for: holds } }) as const;

/**
 * The platform's bathroom cabinets, the space under the stairs (cupboards, drawers, shoes, coats, a desk nook) and home
 * gyms (cupboards either side of a mirror, low storage, a corner of shelves, hidden kit, lockers): part of FURNITURE_SETS
 * (furniture-sets.ts), which says how a set is added. Basins, toilets and mirrors are the room's fixtures, not a set's.
 */
export const ROOM_STORAGE_SETS = [
  {
    id: 'bathroom-storage', name: 'Bathroom cabinets', description: 'A tall cabinet beside the basin, a mirror cabinet over it',
    category: 'bathroom-cabinets', rooms: ['bathroom'], shape: 'straight',
    legs: [{
      floor: [slot(storage('bathroom-tall'))],
      wall: [{ piece: storage('mirror-cabinet'), at: 50 }],
    }],
  },
  {
    id: 'bathroom-towers', name: 'Bathroom tall pair', description: 'Two slim tall cabinets, one each side of a basin or a double vanity',
    category: 'bathroom-cabinets', rooms: ['bathroom'], shape: 'straight',
    legs: [{ floor: [slot(storageHung('bathroom-tall', 'left')), { open: [80, 170], flex: true }, slot(storageHung('bathroom-tall', 'right'))] }],
  },
  {
    id: 'bathroom-over-toilet', name: 'Cupboard over the toilet', description: 'A wall cupboard over the toilet beside a mirror cabinet over the basin',
    category: 'bathroom-cabinets', rooms: ['bathroom'], shape: 'straight',
    legs: [{
      floor: [{ open: [150, 220], flex: true }],
      wall: [{ piece: storage('mirror-cabinet'), at: 10 }, { piece: storage('wall-cupboard', { width: 60, depth: 25, keeps: 'folded' }), at: 110 }],
    }],
  },
  {
    id: 'under-stairs', name: 'Under-stairs cupboard', description: 'A cupboard shaped to the stairs, closed with doors, for coats, shoes and folded things',
    category: 'wardrobe', rooms: ['under-stairs', 'hallway'], shape: 'straight',
    legs: [{ floor: [slot({ wardrobe: { width: 240, shape: 'under-stairs', doors: 'hinged', steps: [{ do: 'equal-doors' }] } })] }],
  },
  {
    id: 'under-stairs-drawers', name: 'Under-stairs drawers', description: 'Drawers and shelves shaped to the stairs, for small things and folded clothes',
    category: 'cupboards', rooms: ['under-stairs'], shape: 'straight',
    legs: [{ floor: [slot(stairs({ small: 40, folded: 30 }, 'none'))] }],
  },
  {
    id: 'under-stairs-shoes', name: 'Under-stairs shoe store', description: 'Open shoe shelves shaped to the stairs',
    category: 'shoe-cabinets', rooms: ['under-stairs'], shape: 'straight',
    legs: [{ floor: [slot(stairs({ shoes: 24 }, 'none'))] }],
  },
  {
    id: 'under-stairs-coats', name: 'Under-stairs coats and shoes', description: 'Coats hung where it is tall, shoes under the low end',
    category: 'wardrobe', rooms: ['under-stairs'], shape: 'straight',
    legs: [{ floor: [slot(stairs({ long: 8, shoes: 12 }, 'none'))] }],
  },
  {
    id: 'under-stairs-desk', name: 'Under-stairs desk nook', description: 'A desk with drawers where it is tall, drawers and shelves shaped to the stairs at the low end',
    category: 'desks', rooms: ['under-stairs', 'office'], shape: 'straight',
    legs: [{ floor: [{ open: [70, 70] }, slot(storage('desk', { width: 130 })), slot(stairs({ small: 20, folded: 20 }, 'none', 180))] }],
  },
  {
    id: 'gym-mirror-wall', name: 'Gym cupboards and mirror', description: 'Two tall cupboards for mats and weights, open wall between them for a mirror',
    category: 'cupboards', rooms: ['gym'], shape: 'straight',
    legs: [{ floor: [slot(storageHung('tall-cupboard', 'right')), { open: [160, 260], flex: true }, slot(storageHung('tall-cupboard', 'left'))] }],
  },
  {
    id: 'gym-low', name: 'Gym low storage', description: 'A storage bench to sit on and a bookcase of open shelves for weights and towels',
    category: 'benches', rooms: ['gym'], shape: 'straight',
    legs: [{ floor: [slot(storage('storage-bench')), { open: [40, 120], flex: true }, slot(storage('bookcase', { depth: 40 }))] }],
  },
  {
    id: 'gym-corner', name: 'Gym corner shelves', description: 'Open shelves round a corner for weights, mats and towels',
    category: 'bookcases', rooms: ['gym'], shape: 'l',
    legs: [
      { clear: [40, 0], floor: [slot(storage('bookcase', { depth: 40 }), true), slot(storage('bookcase', { depth: 40 }), true)] },
      { turn: 'left', floor: [slot(storage('bookcase', { depth: 40 }), true)] },
    ],
  },
  {
    id: 'gym-hidden', name: 'Gym hidden in cupboards', description: 'A wall of tall cupboards that closes over mats, weights and kit',
    category: 'cupboards', rooms: ['gym'], shape: 'straight',
    legs: [{ floor: [0, 1, 2, 3, 4].map(() => slot(storage('tall-cupboard'))) }],
  },
  {
    id: 'gym-lockers', name: 'Gym lockers and bench', description: 'Lockers for kit and a bench to sit on, a chest of drawers for towels',
    category: 'cupboards', rooms: ['gym'], shape: 'straight',
    legs: [{ floor: [slot(storage('lockers'), true), slot(storage('storage-bench')), slot(storage('chest'))] }],
  },
] as const satisfies readonly FurnitureSet[];
