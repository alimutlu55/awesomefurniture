import type { FollowCeilings, RoomEdits } from '../application/room-edits.ports';
import type { Studio } from '../../design/domain/studio/studio';

/** Explicit dependencies of the Shape editor: the face-on drawing of a wall or a ceiling shape. */
export interface SurfaceShapeEditorPorts {
    readonly document: Document;
    readonly backend?: import('./shape-editor-backend').ShapeEditorBackend;
    readonly model: Pick<import('../../editing/application/projects/editor-model.js').EditorModel, 'scene' | 'snapshot' | 'restore'>;
    readonly sceneCommands: FollowCeilings & Pick<RoomEdits, 'editStudio'> & {
        /** Sets a wall's length inside the room, moving its free end (a wall's Size; absent where there are no walls). */
        resizeWallLength?(id: string, length: number, recordHistory?: boolean, quiet?: boolean): boolean;
        /** Why a room would be refused, or null; the drawing's badge says it when a drag stops. */
        studioProblem?(room: Studio): string | null;
    };
    readonly history: Pick<import('../../editing/application/history/design-edits').DesignHistory, 'begin'>;
    readonly redraws: Pick<import('../../editing/application/redraws').Redraws, 'tell'>;
    readonly changes: Pick<import('../../editing/application/changes').Changes, 'together'>;
    readonly listen: (target: EventTarget, type: string, handler: (e: Event) => void, options?: boolean | AddEventListenerOptions) => void;
    readonly callbacks: {
        report(message: string): void;
        /** Undo or redo, for phones, where the sheet stands in for the toolbar. */
        history(step: 'undo' | 'redo'): void;
        /** The drawing turned to the front or the side: turn the room's view with it. */
        viewChanged(): void;
    };
}
