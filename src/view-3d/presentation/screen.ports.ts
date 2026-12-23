/** What the 3D view asks of the screen around it: said here by what the view needs, so it stands without knowing the editor. */

/** Drags and turns that begin on something shown in 3D; the screen owns what they change. */
export interface SceneGestures {
  beginDividerDrag(event: PointerEvent, index: number, target?: EventTarget | null): void;
  beginRotation(event: PointerEvent | null, handle: unknown): void;
  beginWardrobeDrag(event: PointerEvent, axis: unknown, handle?: unknown): void;
  finishRotation(cancel?: boolean): void;
  finishWardrobeDrag(cancel?: boolean): void;
  moveWardrobeFromPointer(event: PointerEvent): void;
  previewAt(event: unknown): void;
  rotateFromPointer(event: PointerEvent): void;
}

/** The panels beside the view: what is open in them, and what a control drawn in the view opens or edits there. */
export interface SceneInspector {
  /** The view stands inside a piece, not in the room. */
  inside(): boolean;
  addCabinet(copy: boolean): boolean;
  crumbUI(): void;
  dividerUI(force?: boolean): void;
  updateItemBar(): void;
  editableDividerClearance(element: HTMLElement, index: number, side: 'before' | 'after'): void;
  editableItemClearance(element: HTMLElement, bay: number, index: number, side: string): void;
  openPillMenu(button: HTMLElement): void;
  selectCabinet(id: number, refresh?: boolean): void;
  setCabinetPose(key: 'x' | 'y' | 'z' | 'angle', value: number): void;
}

/** A short message to the person. */
export interface SceneMessages { toast(message: string | readonly string[], action?: unknown, hold?: number): void }
