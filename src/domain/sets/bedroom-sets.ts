import type { FurnitureSet } from './furniture-set';
import { slot, storage, wardrobe } from './set-pieces';

const COUPLE = { short: 14, long: 4, folded: 12 }, SHARED = { short: 10, long: 2, folded: 10, shoes: 8 }, ONE = { short: 12, long: 3, folded: 10, shoes: 4 };

/**
 * The platform's bedroom wardrobes, one for each way a bedroom is fitted (wall to wall, round a corner, either side of
 * the bed, in the alcoves, either side of a window, with a dressing table): part of FURNITURE_SETS (furniture-sets.ts).
 * Open floor in a set is where the bed, the window or the chimney breast is; doors near a corner start clear of the
 * wardrobe round it, so every door opens and nothing is left blind in the corner.
 */
export const BEDROOM_SETS = [
  {
    id: 'wardrobe-wall', name: 'Wardrobe wall', description: 'Two fitted wardrobes side by side, wall to wall, planned for a couple\'s clothes',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(120, COUPLE), true), slot(wardrobe(120, SHARED), true)] }],
  },
  {
    id: 'wardrobe-corner', name: 'Corner wardrobes', description: 'Wardrobes on two walls, the corner between them left open so both open fully',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'l',
    legs: [
      { clear: [100, 0], floor: [slot(wardrobe(180, COUPLE), true)] },
      { turn: 'left', clear: [40, 0], floor: [slot(wardrobe(100, ONE), true)] },
    ],
  },
  {
    id: 'wardrobes-bed', name: 'Wardrobes either side of the bed', description: 'A wardrobe on each side of a double bed and its bedside tables',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(100, ONE), true), { open: [250, 250] }, slot(wardrobe(100, ONE), true)] }],
  },
  {
    id: 'wardrobes-alcoves', name: 'Alcove wardrobes', description: 'A wardrobe in each alcove either side of a chimney breast',
    category: 'wardrobe', rooms: ['bedroom', 'living'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(120, ONE), true), { open: [40, 40] }, slot(wardrobe(120, ONE), true)] }],
  },
  {
    id: 'wardrobes-window', name: 'Wardrobes either side of a window', description: 'Two wardrobes framing a window, the wall under it left free',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(130, COUPLE), true), { open: [120, 120] }, slot(wardrobe(130, SHARED), true)] }],
  },
  {
    id: 'wardrobes-dressing', name: 'Wardrobes with a dressing table', description: 'A dressing table with drawers between two wardrobes',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(100, ONE), true), slot(storage('desk', { width: 140 })), slot(wardrobe(100, ONE), true)] }],
  },
  {
    id: 'wardrobe-chest', name: 'Wardrobe and chest of drawers', description: 'A fitted wardrobe with a chest of drawers beside it',
    category: 'wardrobe', rooms: ['bedroom'], shape: 'straight',
    legs: [{ floor: [slot(wardrobe(150, { short: 16, long: 4, folded: 10 }), true), slot(storage('chest'))] }],
  },
] as const satisfies readonly FurnitureSet[];
