import { STUDIO_LIMITS as L, roomHeight } from '../../design/domain/studio/studio';
import type { Studio } from '../../design/domain/studio/studio';
import { rectangleRoom, setRoomHeight } from './room-part-tools';
import { setInsideLength } from './studio-edit';

/** The sizes of a whole room inside: its length and width where it is a rectangle, and its ceiling height. Centimetres. */
export type RoomSizeKey = 'room-length' | 'room-width' | 'room-height';
export interface RoomSize { readonly key: RoomSizeKey; readonly label: string; readonly value: number; readonly min: number; readonly max: number }

export function roomSizes(studio: Studio): RoomSize[] {
  const plan = rectangleRoom(studio), side = { min: L.minWallLength, max: L.maxWallLength };
  return [...(plan ? [{ key: 'room-length', label: 'Length', value: plan.length, ...side }, { key: 'room-width', label: 'Width', value: plan.width, ...side }] as const : []),
    { key: 'room-height', label: 'Ceiling height', value: roomHeight(studio), min: L.minHeight, max: L.maxHeight }];
}
/** The room with one of them changed; null: it cannot be. */
export function setRoomSize(studio: Studio, key: RoomSizeKey, value: number): Studio | null {
  if (key === 'room-height') return setRoomHeight(studio, value);
  const plan = rectangleRoom(studio);
  return plan && setInsideLength(studio, key === 'room-length' ? plan.along : plan.across, value);
}
