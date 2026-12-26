/** What goes in a room, by kind: its tab on a phone's Add sheet, and whether it goes on a wall, so that it is there with
 * one chosen. In the order they stand. */
export const ROOM_KINDS = {
  openings: { tab: 'Openings', icon: 'room-door', onWall: true },
  room: { tab: 'Walls', icon: 'room-wall', onWall: false },
  ceilings: { tab: 'Ceiling', icon: 'room-stairs', onWall: true },
  utilities: { tab: 'Utilities', icon: 'room-water', onWall: true },
  fixtures: { tab: 'Fixtures', icon: 'toilet', onWall: true },
  furnishings: { tab: 'Furnishings', icon: 'bed', onWall: false },
} as const;
export type RoomKind = keyof typeof ROOM_KINDS;
const KINDS = Object.keys(ROOM_KINDS) as readonly RoomKind[];
const onWall = (kind: RoomKind) => ROOM_KINDS[kind].onWall;
/** `kinds` with `lead` before the others. */
const ledBy = (lead: RoomKind, kinds: readonly RoomKind[]) => [lead, ...kinds.filter(kind => kind !== lead)];

/** The tabs of a phone's Add sheet for `context`; it opens on the first. For the room: doors and windows first, and the
 * walls before them while there is no room yet. For a wall: what goes on it, the utilities first. */
export function roomTabs(context: string | undefined, hasRoom: boolean): readonly RoomKind[] {
  if (context === 'wall') return ledBy('utilities', KINDS.filter(onWall));
  if (context === 'studio') return hasRoom ? KINDS : ledBy('room', KINDS);
  return [];
}

/** The group of whole rooms on the page beside the room: the last one, and the first while there is no room yet. */
const WHOLE_ROOMS = 'rooms';
/** What a group of that page holds. */
export type RoomCategory = RoomKind | typeof WHOLE_ROOMS;
interface RoomGroup<Held extends RoomCategory = RoomCategory> { readonly id: string; readonly label: string; readonly holds: readonly Held[] }
/** The groups of the page, which has fewer than the sheet has tabs and names them in full. */
const GROUPS: readonly RoomGroup<RoomKind>[] = [
  { id: 'openings', label: 'Doors and windows', holds: ['openings'] },
  { id: 'walls', label: 'Walls and ceiling', holds: ['room', 'ceilings'] },
  { id: 'utilities', label: 'Pipes and power', holds: ['utilities'] },
  { id: 'fixtures', label: 'Bathroom', holds: ['fixtures'] },
  { id: 'furnishings', label: 'Furnishings', holds: ['furnishings'] },
];
const ADD_ROOM: RoomGroup = { id: WHOLE_ROOMS, label: 'Add room', holds: [WHOLE_ROOMS] };
/** The groups as they stand now; with a wall chosen, what goes on it. */
export function roomGroups({ wall, hasRoom }: { readonly wall: boolean; readonly hasRoom: boolean }): readonly RoomGroup[] {
  if (wall) return GROUPS.map(group => ({ ...group, holds: group.holds.filter(onWall) }));
  return hasRoom ? [...GROUPS, ADD_ROOM] : [ADD_ROOM, ...GROUPS];
}
