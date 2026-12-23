/** The shelf board that is chosen: the opening it belongs to (its piece, bay and fitting) and the edge it lies on. */
export type ChosenBoard = { readonly wardrobe: number; readonly bay: number; readonly item: number; readonly edge: 'top' | 'bottom' };
