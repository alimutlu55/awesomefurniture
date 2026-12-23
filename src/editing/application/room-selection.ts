/** The part of the room that is chosen: a wall, a door or window, a ceiling, or what stands or hangs there. */
export type RoomSelection = { readonly kind: 'wall' | 'opening' | 'ceiling' | 'fixture' | 'furnishing'; readonly id: string } | null;
