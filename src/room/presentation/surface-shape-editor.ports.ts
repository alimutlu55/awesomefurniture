import type { Studio } from '../../design/domain/studio/studio';
import type { StudioContext } from '../../catalogue/domain/studio-context';

/** Explicit dependencies of the Shape editor: the face-on drawing of a wall or a ceiling shape. */
export interface SurfaceShapeEditorPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    readonly document: Document;
    readonly backend?: import('./shape-editor-backend').ShapeEditorBackend;
    readonly model: Pick<ReturnType<typeof import('../../editing/application/projects/editor-model.js').createEditorModel>, 'scene' | 'snapshot' | 'restore'>;
    readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../layout/application/commands/scene-commands').createSceneCommands>, 'followCeilings'>> & {
        /** Applies a room edit after the room's rules; `recordHistory` false previews a drag, `quiet` keeps refusals silent. */
        editStudio(edit: (room: Studio) => Studio | null, recordHistory?: boolean, quiet?: boolean): boolean;
        /** Sets a wall's length inside the room, moving its free end (a wall's Size; absent where there are no walls). */
        resizeWallLength?(id: string, length: number, recordHistory?: boolean, quiet?: boolean): boolean;
        /** Why a room would be refused, or null; the drawing's badge says it when a drag stops. */
        studioProblem?(room: Studio): string | null;
    };
    readonly history: { checkpoint(snapshot: string): void };
    readonly listen: (target: EventTarget, type: string, handler: (e: Event) => void, options?: boolean | AddEventListenerOptions) => void;
    readonly callbacks: {
        /** The room changed during a drag: redraw it. */
        redraw(): void;
        /** Wardrobes under a ceiling changed shape during a drag: rebuild them too. */
        rebuild(): void;
        /** An edit was committed: rebuild everything and the undo buttons. */
        refresh(): void;
        report(message: string): void;
        /** Undo or redo, for phones, where the sheet stands in for the toolbar. */
        history(step: 'undo' | 'redo'): void;
        /** The drawing turned to the front or the side: turn the room's view with it. */
        viewChanged(): void;
    };
}
