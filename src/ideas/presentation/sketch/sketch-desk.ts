import type { SketchPath } from '../../../design/domain/sketch/sketch';
import type { SketchDrawing } from '../../domain/sketch/sketch-panels';
import type { Recognition } from '../../domain/sketch/sketch-recognize';
import type { SketchProblem } from '../../../furniture/domain/sketch/sketch-rules';
import type { ObjectRef, SketchPiece } from '../../domain/sketch/sketch-objects';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { SketchScene } from './sketch-canvas';

/** What the parts of the sketch sheet share: the drawing, what is picked, and how a change is shown and kept. The sheet
 * (sketch-sheet.ts) holds it; the hands on the drawing (sketch-hands.ts), the fittings to drag in (sketch-kit.ts) and the
 * panel of what is picked (sketch-picked.ts) work on it. */
export type SketchTool = 'move' | 'draw' | 'erase';
/** One thing picked: a board drawn, a fitting (or a shelf a space spreads), or a space. */
export interface Picked { readonly panel?: string | undefined; readonly item?: ObjectRef | undefined; readonly cell?: SketchPath | undefined }
/** A drawing read and built once. `piece`: null until its boards make one. */
export interface SketchReading {
  readonly seen: Recognition;
  readonly problems: readonly SketchProblem[];
  readonly design: EditorDesign | null;
  readonly piece: SketchPiece | null;
}
export interface SketchDesk {
  /** The drawing as kept. */
  drawing(): SketchDrawing;
  /** That drawing read, or any other. */
  read(drawing?: SketchDrawing): SketchReading;
  /** Shown while something is held: the drawing it would make, what is held over it, and what to say meanwhile. */
  show(live: SketchDrawing | null, preview?: SketchScene['preview'], note?: { readonly message: string; readonly bad: boolean }): void;
  /** Drawn again: the view moved. */
  redraw(): void;
  /** A drawing just resized with its curved corners no larger than can be built at that size: they go down with it. */
  fit(next: SketchDrawing): SketchDrawing;
  /** Kept, as one undo step, with what is picked then. */
  commit(next: SketchDrawing, picked?: Picked): void;
  picked(): Picked;
  /** Picked by being put there, its panel not open yet (on a phone it would cover the drawing): a tap on it opens it. */
  quiet(): boolean;
  pick(next: Picked): void;
  say(message: string, bad?: boolean): void;
  tool(): SketchTool;
  /** Whether what stands behind doors is drawn (See inside), and shown from now on. */
  insideShown(): boolean;
  showInside(): void;
}

/** What is picked as the drawing now stands: nothing, once the space, board or fitting it was is gone. `found`: whether a
 * fitting is still there. */
export function stillThere(picked: Picked, drawing: SketchDrawing, seen: SketchReading['seen'], found: (ref: ObjectRef) => boolean): Picked {
  if (picked.cell !== undefined && !seen.cells.some(c => c.path === picked.cell)) return {};
  if (picked.panel && !drawing.panels.some(p => p.id === picked.panel)) return {};
  return picked.item && !found(picked.item) ? {} : picked;
}

/** Why a drawing cannot be built that could before: the first problem it adds. Doors too wide are put right (two doors). */
export function newProblem(desk: SketchDesk, next: SketchDrawing): string | undefined {
  const known = new Set(desk.read().problems.map(p => p.message));
  return desk.read(next).problems.find(p => !known.has(p.message) && !isLeafProblem(p))?.message;
}
/** Whether a board is the piece's own frame (a side, the top, the base): it is moved, but has no free ends to pull. */
export const isFrameBoard = (seen: Recognition, id: string) => !!seen.sketch && ['side', 'top', 'base'].includes(seen.roles.get(id) ?? '');
export const isLeafProblem = (p: SketchProblem) => /leaf/.test(p.message);
