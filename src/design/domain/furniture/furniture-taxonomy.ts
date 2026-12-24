/**
 * The furniture taxonomy: one category tree every piece the Add sheet offers is filed under, as shops and product
 * catalogues file them. Categories are data: the Add sheet's tiles, their names and the room filter all come from here,
 * so a new kind of furniture is one entry here and one item pointing at it, never a change to menu code.
 *
 * - `parent` makes the tree (Furniture › Cabinets and storage › Kitchen cabinets › Wall cabinets); only categories with
 *   items are shown.
 * - `rooms` is an attribute to filter by, not a category: a wardrobe belongs in a bedroom and a hallway. A category that
 *   belongs in rooms is a tile; those over it only hold tiles together, and those under it are the groups on its page, at
 *   any depth. Its first room is the one it is made for.
 * - `google` is the matching Google Product Taxonomy path where one exists, for shopping feeds and analytics.
 * Names follow furniture retail (IKEA: "Chests of drawers", "Sideboards", "Shoe cabinets").
 */
export const ROOMS = [
  { key: 'bedroom', label: 'Bedroom' },
  { key: 'living', label: 'Living room' },
  { key: 'hallway', label: 'Hallway' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'laundry', label: 'Laundry' },
  { key: 'dressing', label: 'Dressing room' },
  { key: 'office', label: 'Home office' },
  { key: 'kids', label: 'Kids\' room' },
  { key: 'dining', label: 'Dining room' },
  { key: 'bathroom', label: 'Bathroom' },
  { key: 'garage', label: 'Garage' },
  { key: 'under-stairs', label: 'Under the stairs' },
  { key: 'gym', label: 'Home gym' },
] as const;
export type RoomKey = typeof ROOMS[number]['key'];

export interface FurnitureCategory {
  readonly id: string;
  readonly label: string;
  readonly parent: string | null;
  readonly rooms: readonly RoomKey[];
  readonly google?: string;
}

export const FURNITURE_CATEGORIES = [
  { id: 'furniture', label: 'Furniture', parent: null, rooms: [], google: 'Furniture' },
  { id: 'cabinets-storage', label: 'Cabinets and storage', parent: 'furniture', rooms: [], google: 'Furniture > Cabinets & Storage' },
  { id: 'wardrobe', label: 'Wardrobes', parent: 'cabinets-storage', rooms: ['bedroom', 'hallway', 'kids', 'under-stairs'],
    google: 'Furniture > Cabinets & Storage > Armoires & Wardrobes' },
  { id: 'chests', label: 'Chests of drawers', parent: 'cabinets-storage', rooms: ['bedroom', 'kids'] },
  { id: 'sideboards', label: 'Sideboards and TV units', parent: 'cabinets-storage', rooms: ['living', 'dining'],
    google: 'Furniture > Cabinets & Storage > Buffets & Sideboards' },
  { id: 'display-cabinets', label: 'Display and drinks cabinets', parent: 'cabinets-storage', rooms: ['living', 'dining'] },
  { id: 'bookcases', label: 'Bookcases and shelving', parent: 'furniture', rooms: ['living', 'office', 'kids', 'dining', 'gym', 'garage'],
    google: 'Furniture > Shelving > Bookcases & Standing Shelves' },
  { id: 'desks', label: 'Desks', parent: 'furniture', rooms: ['office', 'kids', 'bedroom', 'under-stairs'], google: 'Furniture > Office Furniture > Desks' },
  { id: 'benches', label: 'Benches and window seats', parent: 'furniture', rooms: ['hallway', 'bedroom', 'kids', 'living', 'dining', 'gym', 'garage'],
    google: 'Furniture > Benches > Storage & Entryway Benches' },
  { id: 'shoe-cabinets', label: 'Shoe cabinets', parent: 'cabinets-storage', rooms: ['hallway', 'under-stairs'] },
  { id: 'cupboards', label: 'Cupboards and lockers', parent: 'cabinets-storage', rooms: ['hallway', 'garage', 'laundry', 'under-stairs', 'gym'],
    google: 'Furniture > Cabinets & Storage > Storage Cabinets & Lockers' },
  { id: 'kids-storage', label: 'Kids\' storage', parent: 'cabinets-storage', rooms: ['kids'] },
  { id: 'bathroom-cabinets', label: 'Bathroom cabinets', parent: 'cabinets-storage', rooms: ['bathroom'] },
  { id: 'kitchen', label: 'Kitchen cabinets', parent: 'cabinets-storage', rooms: ['kitchen', 'dining', 'garage'] },
  { id: 'kitchen-base', label: 'Base cabinets', parent: 'kitchen', rooms: [] },
  { id: 'kitchen-wall', label: 'Wall cabinets', parent: 'kitchen', rooms: [] },
  { id: 'kitchen-tall', label: 'Tall cabinets', parent: 'kitchen', rooms: [] },
  { id: 'kitchen-strips', label: 'Strips and panels', parent: 'kitchen', rooms: [] },
  { id: 'kitchen-empty', label: 'Empty carcasses', parent: 'kitchen', rooms: [] },
  { id: 'laundry', label: 'Laundry', parent: 'cabinets-storage', rooms: ['laundry'] },
  { id: 'dressings', label: 'Dressings', parent: 'cabinets-storage', rooms: ['dressing', 'bedroom'] },
] as const satisfies readonly FurnitureCategory[];

export type FurnitureCategoryId = typeof FURNITURE_CATEGORIES[number]['id'];

export function furnitureCategory(id: string): FurnitureCategory | undefined {
  return (FURNITURE_CATEGORIES as readonly FurnitureCategory[]).find(c => c.id === id);
}

/** The categories that belong in rooms, in the tree's order: a tile each. */
export const tileCategories = (): FurnitureCategory[] => (FURNITURE_CATEGORIES as readonly FurnitureCategory[]).filter(c => c.rooms.length > 0);

/** The tile a category is under: itself, or the nearest over it that belongs in rooms. */
export function tileOf(id: string): string {
  const own = furnitureCategory(id);
  return own?.parent && !own.rooms.length ? tileOf(own.parent) : id;
}

/** The ids from the root down to a category's parent ("furniture", "cabinets-storage"). */
export function categoryAncestors(id: string): string[] {
  const path: string[] = [];
  for (let c = furnitureCategory(furnitureCategory(id)?.parent ?? ''); c; c = furnitureCategory(c.parent ?? '')) path.unshift(c.id);
  return path;
}

/** The labels from the root down to a category's parent: where it sits ("Furniture", "Cabinets and storage"). */
export function categoryPath(id: string): string[] {
  return categoryAncestors(id).map(ancestor => furnitureCategory(ancestor)!.label);
}
