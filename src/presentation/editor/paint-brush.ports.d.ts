import type { PaintChange } from '../../application/commands/paint-commands';

/** What the paint brush needs: where it shows, how it finds the piece under a tap, and how it paints. */
export interface PaintBrushPorts {
  /** The 3D view's box: the brush floats over it. */
  readonly view: HTMLElement;
  /** Where Escape is heard: the editor's own document scope. */
  readonly keys: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, listener: (event: Event) => void, options?: boolean | AddEventListenerOptions): void };
  /** The wardrobe or cabinet under the pointer, or undefined. */
  pieceAt(event: PointerEvent): number | undefined;
  /** How many pieces the scene holds: the brush shows from two. */
  pieces(): number;
  paintPiece(id: number, change: PaintChange): number;
  paintEveryPiece(change: PaintChange): number;
  /** The settings panel, where finishes are chosen: a press in it keeps the brush. */
  panel(): HTMLElement | null;
  /** Redraws the panels after a piece changed. */
  refresh(): void;
}

/** What the brush carries: the finish, the swatch it shows, and a name for screen readers. */
export interface BrushLoad {
  readonly change: PaintChange;
  readonly colour: string;
  readonly image?: string | undefined;
  readonly name: string;
}
