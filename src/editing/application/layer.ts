import type { Selected } from './selection';

/**
 * A design has two layers, the room and the furniture in it, and one of them is worked on at a time: a tap or a drag takes
 * hold of what is in it, and the other one is locked. The 3D view and the plan ask here, so both keep to the same layer.
 */
type Layer = Pick<Selected, 'viewMode'>;
export const roomOpen = ({ viewMode }: Layer): boolean => viewMode === 'studio';
export const furnitureOpen = (layer: Layer): boolean => !roomOpen(layer);
