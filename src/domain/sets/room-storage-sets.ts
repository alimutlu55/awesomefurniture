import type { FurnitureSet } from './furniture-set';

/** The platform's living and dining storage, walk-ins, hallways, offices, kids' rooms,
 * bathrooms and under the stairs: part of FURNITURE_SETS
 * (furniture-sets.ts), which says how a set is added. */
export const ROOM_STORAGE_SETS = [
  {
    id: 'dining-drinks', name: 'Sideboard and drinks cabinet', description: 'A drinks cabinet with glass doors beside a sideboard',
    category: 'display-cabinets', rooms: ['dining'], shape: 'straight',
    legs: [{ floor: [{ piece: { storage: { piece: 'drinks-cabinet' } } }, { piece: { storage: { piece: 'sideboard' } }, flex: true }] }],
  },
  {
    id: 'bathroom-storage', name: 'Bathroom cabinets', description: 'A tall cabinet hung beside the basin, a mirror cabinet over it',
    category: 'bathroom-cabinets', rooms: ['bathroom'], shape: 'straight',
    legs: [{
      floor: [{ piece: { storage: { piece: 'bathroom-tall' } } }],
      wall: [{ piece: { storage: { piece: 'mirror-cabinet' } }, at: 50 }],
    }],
  },
  {
    id: 'under-stairs', name: 'Under-stairs cupboard', description: 'A wardrobe shaped to the stairs over it, its inside planned by Auto design',
    category: 'wardrobe', rooms: ['under-stairs', 'hallway'], shape: 'straight',
    legs: [{ floor: [{ piece: { wardrobe: { width: 240, shape: 'under-stairs', doors: 'hinged' } } }] }],
  },
] as const satisfies readonly FurnitureSet[];
