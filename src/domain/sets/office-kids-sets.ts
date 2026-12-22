import type { FurnitureSet } from './furniture-set';
import { slot, storage, storageHung, wardrobe } from './set-pieces';

const KID = { short: 16, folded: 16, shoes: 6 };
/** Whom a kids' set is for: the rails and shelves of its wardrobes are planned for a child this tall (cm) to reach. */
const CHILD = { usedBy: { key: 'child', height: 120 } } as const;

/**
 * The platform's home offices and kids' rooms, one for each way they are fitted: part of FURNITURE_SETS
 * (furniture-sets.ts). A desk always built in (the desk preset, with its drawers), a window over a desk kept clear of
 * shelves, and a kids' wardrobe low enough to reach into.
 */
export const OFFICE_KIDS_SETS = [
  {
    id: 'office-desk-wall', name: 'Desk wall', description: 'A desk between two bookcases, shelves on the wall over it',
    category: 'desks', rooms: ['office'], shape: 'straight',
    legs: [{
      floor: [slot(storage('bookcase')), slot(storage('desk'), true), slot(storage('bookcase'))],
      wall: [{ piece: storage('wall-shelves', { width: 70 }), at: 80 }, { piece: storage('wall-shelves', { width: 70 }), at: 150 }],
    }],
  },
  {
    id: 'office-window-desk', name: 'Window desk with bookcases', description: 'A desk under the window, a bookcase on each side',
    category: 'desks', rooms: ['office', 'bedroom'], shape: 'straight',
    legs: [{ floor: [slot(storage('bookcase', { width: 100 }), true), slot(storage('desk', { width: 140 })), slot(storage('bookcase', { width: 100 }), true)] }],
  },
  {
    id: 'office-two-desks', name: 'Desk for two', description: 'Two desks side by side with a chest of drawers between them, shelves over both',
    category: 'desks', rooms: ['office'], shape: 'straight',
    legs: [{
      floor: [slot(storage('desk', { width: 140 }), true), slot(storage('chest', { width: 60 })), slot(storage('desk', { width: 140 }), true)],
      wall: [{ piece: storage('wall-shelves', { width: 120 }), over: 0 }, { piece: storage('wall-shelves', { width: 120 }), over: 2 }],
    }],
  },
  {
    id: 'office-desk-cupboards', name: 'Desk with tall cupboards', description: 'A desk between two tall cupboards, a wall cupboard over it',
    category: 'desks', rooms: ['office', 'bedroom'], shape: 'straight',
    legs: [{
      floor: [slot(storageHung('tall-cupboard', 'left')), slot(storage('desk'), true), slot(storageHung('tall-cupboard', 'right'))],
      wall: [{ piece: storage('wall-cupboard'), at: 90 }],
    }],
  },
  {
    id: 'office-desk-sideboard', name: 'Desk with a sideboard', description: 'A desk and a low sideboard for files along one wall, shelves over the sideboard',
    category: 'desks', rooms: ['office'], shape: 'straight',
    legs: [{
      floor: [slot(storage('desk', { width: 140 })), slot(storage('sideboard', { keeps: 'books' }), true)],
      wall: [{ piece: storage('wall-shelves', { width: 120 }), at: 170 }],
    }],
  },
  {
    id: 'kids-wardrobe-toys', name: 'Kids\' wardrobe and toy storage', description: 'A wardrobe for a child\'s clothes beside low toy cubbies',
    category: 'kids-storage', rooms: ['kids'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(100, { short: 20, folded: 20, shoes: 6 }, 'hinged', CHILD)), slot(storage('toy-storage'), true)] }],
  },
  {
    id: 'kids-wardrobe-desk', name: 'Kids\' wardrobe and desk', description: 'A wardrobe, a desk and a bookcase along one wall',
    category: 'kids-storage', rooms: ['kids'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(110, KID, 'hinged', CHILD), true), slot(storage('desk', { width: 140 })), slot(storageHung('bookcase', 'right'))] }],
  },
  {
    id: 'kids-shared', name: 'Shared kids\' wardrobes', description: 'A wardrobe for each child with toy storage between them',
    category: 'kids-storage', rooms: ['kids'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(100, KID, 'hinged', CHILD), true), slot(storage('toy-storage')), slot(wardrobe(100, KID, 'hinged', CHILD), true)] }],
  },
  {
    id: 'kids-toy-wall', name: 'Toy wall by the window', description: 'A window seat with drawers under the window, open toy cubbies either side',
    category: 'kids-storage', rooms: ['kids'], shape: 'straight',
    legs: [{ floor: [slot(storage('toy-storage', { width: 100 }), true), slot(storage('window-seat', { width: 140 })), slot(storage('toy-storage', { width: 100 }), true)] }],
  },
  {
    id: 'kids-corner', name: 'Kids\' corner wardrobe and shelves', description: 'A wardrobe on one wall and a bookcase round the corner, the corner left open',
    category: 'kids-storage', rooms: ['kids'], shape: 'l',
    legs: [{ clear: [60, 0], floor: [slot(wardrobe(160, KID, 'hinged', CHILD), true)] }, { turn: 'left', clear: [10, 0], floor: [slot(storage('bookcase', { width: 100 }))] }],
  },
  {
    id: 'kids-study', name: 'Study corner', description: 'A desk and a bookcase, shelves over the desk',
    category: 'desks', rooms: ['kids', 'office'], shape: 'straight',
    legs: [{ floor: [slot(storage('desk', { width: 140 })), slot(storage('bookcase'))], wall: [{ piece: storage('wall-shelves'), at: 30 }] }],
  },
  {
    id: 'nursery', name: 'Nursery', description: 'A changing unit with shelves over it, a small wardrobe beside',
    category: 'kids-storage', rooms: ['kids'], shape: 'straight',
    legs: [{
      floor: [slot(wardrobe(100, { short: 24, folded: 20 }, 'hinged', CHILD)), slot(storage('changing-unit')), slot(storage('toy-storage'), true)],
      wall: [{ piece: storage('wall-shelves'), over: 1 }],
    }],
  },
] as const satisfies readonly FurnitureSet[];
