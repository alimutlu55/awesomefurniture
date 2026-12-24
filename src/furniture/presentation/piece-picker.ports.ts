import type { PaintChange } from '../application/finish-change';
import type { ViewFollowers } from '../../kit/presentation/view-followers';

/** What picking pieces for a finish needs: where it shows, which piece is under a tap and where each is, and how to paint. */
export interface PiecePickerPorts {
  /** The 3D view's box: the bar and the ticks float over it. */
  readonly view: HTMLElement;
  /** Where Escape is heard: the editor's window, wherever the focus is. */
  readonly keys: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, listener: (event: Event) => void, options?: boolean | AddEventListenerOptions): void };
  /** The wardrobe or cabinet under the pointer, or undefined. */
  pieceAt(event: PointerEvent): number | undefined;
  /** Where a piece's middle is on screen, in canvas pixels, or null. */
  pieceScreen(id: number): { x: number; y: number } | null;
  readonly followers: ViewFollowers;
  /** The selected piece: it is picked from the start. */
  activeId(): number | undefined;
  /** Paints the picked pieces in one undo step; how many changed. */
  paint(ids: readonly number[], change: PaintChange): number;
  /** Closes the settings panel, so the pieces can be tapped. */
  closePanel(): void;
}

/** The finish being given: the change and the swatch the bar shows. */
export interface PickLoad {
  readonly change: PaintChange;
  readonly colour: string;
  readonly image?: string | undefined;
  readonly name: string;
  /** The piece the finish is copied from (Copy finish): it is not picked, and a tap on it does nothing. */
  readonly source?: number | undefined;
}
