import type { BoardPreview, OpeningBoard } from '../application/commands/opening-boards';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { ChosenLeaf, Selection } from '../../editing/application/selection';
import type { Edits } from '../../editing/application/redraws';
import type { SettingsPanel } from '../../kit/presentation/settings-panel';
import type { ViewFollowers } from '../../kit/presentation/view-followers';
import type { ColumnDoors } from '../domain/door-choices';

type Listenable = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
interface EditorLifetime {
  listen(target: Listenable, type: string, listener: (event: Event) => void, options?: boolean | AddEventListenerOptions): void;
  cleanup(dispose: () => void): void;
}
/** A board being placed in an opening too large for doors: where it is, and what each side of it would be. */
export interface PlacingBoard extends BoardPreview { readonly key: string; readonly kind: OpeningBoard }
/** A point of the piece's front on screen, in the view's own pixels. */
export interface ScreenPoint { readonly x: number; readonly y: number; readonly behind: boolean }

/** What Fronts on the piece needs: where it draws, the chosen piece, where on its front a pointer is, and the commands. */
export interface DoorModePorts {
  /** The 3D view's box: the marks stand over it. */
  readonly view: HTMLElement;
  /** The toolbar: what ends placing a board (Cancel, Middle, Place) stands in it. */
  readonly toolbar: HTMLElement;
  readonly lifetime: EditorLifetime;
  readonly settings: SettingsPanel;
  readonly edits: Edits;
  readonly selectionState: Pick<Selection, 'placingDoors' | 'doorColumn' | 'leaf' | 'focusOn' | 'change' | 'toFurniture'>;
  /** The chosen piece: its design, while there is one, and its id. */
  piece(): EditorDesign | undefined;
  pieceId(): number;
  /** Its bays' widths. */
  widths(): readonly number[];
  closeFronts(): void;
  /** Whether the Fronts panel is open for this piece: its columns are chosen on it for as long as it is. */
  panelOpen(): boolean;
  openPanel(): void;
  closePanel(): void;
  /** The panel's own box: on a phone it covers the view's foot. */
  panelBox(): DOMRect | undefined;
  /** The point on the chosen piece's front under the pointer, in its frame (x from its middle, y from the floor), or null. */
  frontPoint(event: { readonly clientX: number; readonly clientY: number }): { x: number; y: number } | null;
  /** Where a point of the front is on screen: `x` from the piece's left outer face, `y` from the floor, `inward` behind the front. */
  frontScreen(x: number, y: number, inward?: number): ScreenPoint;
  readonly followers: ViewFollowers;
  /** The door under the pointer. */
  leafAt(event: PointerEvent): ChosenLeaf | undefined;
  readonly commands: {
    setSlidingDoors(change: object | null): boolean;
    boardPreview(key: string, kind: OpeningBoard, at: number): BoardPreview | null;
    placeBoard(key: string, kind: OpeningBoard, at: number): boolean;
  };
  /** Tells the person why a tap did nothing (a kitchen fitting's own front is no door space). */
  report(message: string): void;
  /** The board being placed is somewhere else: what the toolbar says of its two sides is said anew. */
  boardMoved(): void;
}

/** What the row of doors in the Fronts panel needs. */
export interface DoorPanelPorts extends Pick<DoorModePorts, 'lifetime' | 'settings' | 'edits' | 'piece' | 'widths'> {
  /** Whether the panel speaks for several pieces now (doors-scope.ts), which then keeps the doors' type itself. */
  several(): boolean;
  /** The Doors section of Fronts, where the row stands. */
  panel(): HTMLElement | null | undefined;
  /** The column of the piece's front the row is for (its first space, bay.row); null: the whole piece. */
  column(): string | null;
  chooseColumn(key: string | null): void;
  readonly commands: { setColumnDoors(key: string, id: ColumnDoors): string | null; putAllDoors(): string | null };
  /** Whether the piece takes doors at all: a piece its drawers close has no Doors tab. */
  offerDoors(takes: boolean): void;
}
