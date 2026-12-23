import type { OpeningKind, Studio } from '../../design/domain/studio/studio';

/** Furniture that goes with a moving wall: where it stood, and the room before the move. */
export interface Carried { readonly from: Studio; readonly wall: string; readonly list: readonly { id: number; x: number; z: number }[] }

/** What stands under a ceiling is fitted to it after a room edit; `refit` false while it is dragged. True when a piece changed. */
export interface FollowCeilings { followCeilings(refit?: boolean): boolean }

/** What the room's own tools ask for. The room does not know the furniture in it: whoever does (the layout) answers these,
 * so a wall is never moved into a wardrobe and a wardrobe on it comes along. */
export interface RoomEdits extends FollowCeilings {
  /** Applies a room edit after every rule; `recordHistory` false previews a drag, `quiet` keeps refusals silent. */
  editStudio(edit: (room: Studio) => Studio | null, recordHistory?: boolean, quiet?: boolean): boolean;
  /** Why a room would be refused, or null; furniture `carried` with a wall is judged where it would stand. */
  studioProblem(next: Studio, carried?: Carried): string | null;
  /** The new wall's id, or null when there is no space for one. */
  addStudioWall(prefer?: string): string | null;
  addStudioOpening(kind: OpeningKind, wallId?: string): string | null;
  standingAgainst(wallId: string): Carried;
  carryWardrobes(carried: Carried, next: Studio): void;
}
