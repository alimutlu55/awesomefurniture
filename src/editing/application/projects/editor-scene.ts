import { type BuiltInStudioId, createStudio, DEFAULT_STARTING_ROOM } from '../../../design/domain/studio/studio-templates';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { Studio } from '../../../design/domain/studio/studio';

/** Editing context is transient and is stripped by the document mapper. */
export interface EditorSelectionContext {
 sel: number; item: number; divider: number;
 space: { i: number; x: number; y: number } | null;
 open: boolean;
}
export type EditorState = EditorDesign & EditorSelectionContext;
export interface EditorCabinet {
  id: number; name: string; x: number; y: number; z: number; angle: number; state: EditorState;
}
export interface EditorScene {
  wardrobes: EditorCabinet[]; activeWardrobe: number; nextWardrobeId: number;
  /** The room around the wardrobes. Absent: an open floor. */
  studio?: Studio | undefined;
  /** The project's max reach height (cm), shared by every wardrobe and cabinet in it. Absent: not set. */
  maxReach?: number | undefined;
}

/** A new design, and what Reset returns to: a furnished-free room, no wardrobe, so the user picks the furniture to add.
 * `room`: the business's starting room (B81), the bedroom when it names none. */
export function startingScene(room: BuiltInStudioId = DEFAULT_STARTING_ROOM): EditorScene {
 return {wardrobes:[],activeWardrobe:0,nextWardrobeId:1,studio:createStudio(room)};
}
