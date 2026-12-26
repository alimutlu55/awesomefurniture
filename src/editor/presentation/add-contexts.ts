/** What the Add sheet adds to when that is not the chosen space of a piece: the title it has then, the folds that are open
 * in it, and whether what is chosen stays chosen, being what is added to. */
export const ADD_CONTEXTS = {
  furniture: { title: 'Add furniture', folds: ['.shape-add', '.kitchen-add'], keepsChoice: false },
  wardrobe: { title: 'Add wardrobe', folds: ['.shape-add'], keepsChoice: false },
  kitchen: { title: 'Add cabinet', folds: ['.kitchen-add'], keepsChoice: false },
  room: { title: 'Walls', folds: ['.room-add'], keepsChoice: false },
  studio: { title: 'Add', folds: ['.room-add'], keepsChoice: true },
  wall: { title: 'Add', folds: ['.room-add'], keepsChoice: true },
} as const;
export type AddContext = keyof typeof ADD_CONTEXTS;
export const isAddContext = (name: string | null | undefined): name is AddContext => typeof name === 'string' && Object.hasOwn(ADD_CONTEXTS, name);
