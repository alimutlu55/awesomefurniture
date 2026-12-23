import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import type { RoomAt } from '../../domain/kitchen/worktop-places';

/**
 * Whether the cabinets of a scene have room for a sink or hob at a place on their worktops. The fit proof answers it
 * (build/application/projects/misfit.ts), which stands above this module, so whoever runs an edit hands it in.
 *
 * Handed to none while a design given before is opened: that one opens as it was given, and Design check says what is wrong.
 */
export type RoomUnder = (scene: EditorScene) => RoomAt;
