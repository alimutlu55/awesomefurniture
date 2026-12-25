import type { RoomEdits } from '../application/room-edits.ports';
import type { Changes } from '../../editing/application/changes';
import type { Selection } from '../../editing/application/selection';
import type { StudioContext } from '../../catalogue/domain/studio-context';
type Point = { x: number; y: number; z: number };

/** A handle on the room: a corner, "+" on a free wall end, a ceiling shape's depth or lift grip. A wall, an
 * opening or a ceiling dragged by its own surface gets a handle where it was grabbed, never drawn. Outlines are
 * shaped in the Shape editor, not on the model. */
export interface RoomHandle {
    readonly key: string;
    readonly kind: 'corner' | 'wall' | 'extend' | 'opening' | 'depth' | 'tilt' | 'lift' | 'turn';
    readonly id: string;
    x: number; y: number; z: number;
    readonly label: string;
    /** A wall grip's room side, an opening grip's direction along the wall. */
    readonly nx?: number; readonly nz?: number; readonly ux?: number; readonly uz?: number;
    /** A turn handle's piece angle, shown on it while it turns. */
    readonly angle?: number;
}
/** A live dimension: a ruler from a to b, in scene centimetres. */
export interface RoomMeasure {
    readonly a: Point; readonly b: Point; readonly text: string;
    /** The field a tap on it opens, to type the length exactly. */
    readonly edit?: string;
    /** A vertical measurement (a height); lengths on the floor by default. */
    readonly axis?: 'height';
    /** Amber: less than a person needs there (the free floor in front of a toilet). */
    readonly tone?: 'warn';
}

/** Explicit dependencies of the room editor. */
export interface StudioEditorPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    readonly model: Pick<import('../../editing/application/projects/editor-model.js').EditorModel, 'scene'>;
    readonly sceneCommands: RoomEdits;
    readonly history: Pick<import('../../editing/application/history/design-edits').DesignHistory, 'begin'>;
    readonly redraws: Pick<import('../../editing/application/redraws').Redraws, 'tell'>;
    readonly picking: {
        groundPoint(e: PointerEvent, height?: number): { x: number; z: number } | null;
        screenPoint(p: Point): { x: number; y: number };
    };
    readonly selectionState: Pick<Selection, 'room' | 'change'>;
    readonly changes: Pick<Changes, 'together'>;
    readonly callbacks: {
        /** A part of the room is about to be selected: the piece that was lets go. */
        leaveFurniture(): void;
        /** Another part of the room is selected: the panels that were open for the one before follow. */
        selectionChanged(): void;
        /** Opens the toolbar's fields for the selection, with one field in focus (tap to type). */
        openFields(action: string, field: string): void;
        report(message: string): void;
        /** The size of the whole room is open: its sizes stand in the room. */
        sizingRoom(): boolean;
    };
}
