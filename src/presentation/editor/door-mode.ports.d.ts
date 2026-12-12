import type { EditorState } from '../../application/projects/editor-scene';
import type { DoorLayoutId } from '../../domain/wardrobe/door-plans';
import type { DoorDraft } from '../viewport/door-spaces';

type Listenable = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/** What placing doors needs: where its bar shows, the chosen piece, where on its front a pointer is, and the commands. */
export interface DoorModePorts {
  /** The 3D view's box: the bar floats over its foot, where the toolbar stands. */
  readonly view: HTMLElement;
  /** Where Escape is heard: the editor's window, wherever the focus is. */
  readonly keys: Listenable;
  readonly lifetime: {
    listen(target: Listenable, type: string, listener: (event: Event) => void, options?: boolean | AddEventListenerOptions): void;
    cleanup(dispose: () => void): void;
  };
  /** The Doors section of Doors & handles, where the layouts are offered too. */
  panel(): HTMLElement | null | undefined;
  /** Closes the settings panel, so the piece can be drawn on. */
  closePanel(): void;
  readonly selectionState: { placingDoors: boolean; doorDraft: DoorDraft | null; leaf: unknown; focusOn: boolean };
  /** The chosen piece: its design, while there is one. */
  piece(): EditorState | undefined;
  /** Its bays' widths. */
  widths(): readonly number[];
  closeFronts(): void;
  /** The point on the chosen piece's front under the pointer, in its frame (x from its middle, y from the floor), or null. */
  frontPoint(event: PointerEvent): { x: number; y: number } | null;
  readonly commands: {
    layOutDoors(id: DoorLayoutId): string | null;
    doorAcross(from: string, to: string): string | null;
    putDoorOn(key: string): string | null;
    takeDoorOff(key: string): string | null;
  };
  /** Tells the person why a tap did nothing (a kitchen fitting's own front is no door space). */
  report(message: string): void;
  /** Undoes the last change. */
  undo(): void;
  /** Rebuilds the 3D view (the outlines, the drag). */
  redraw(): void;
  /** Turns the view squarely onto the chosen piece's front, `below` pixels at the view's foot kept free for the bar. */
  frame(below: number): void;
}
