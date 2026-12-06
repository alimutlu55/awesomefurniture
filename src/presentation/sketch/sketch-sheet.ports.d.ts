import type { Sketch } from '../../domain/sketch/sketch';
import type { SketchProblem } from '../../domain/sketch/sketch-rules';
import type { SketchCheck } from '../../application/commands/sketch-commands';

/** Explicit dependencies of the sketch sheet: a piece drawn from the front, over the editor. */
export interface SketchSheetPorts {
  readonly dom: Pick<ReturnType<typeof import('../editor/editor-dom').createEditorDom>, '$' | 'document'>;
  readonly lifetime: Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'frame' | 'observe'>;
  /** The design a sketch makes and its problems, kept as the piece being redrawn has it (materials, front style). */
  check(sketch: Sketch): SketchCheck;
  /** Puts the sketch into the editor: a new piece, or the piece it redraws. Returns its problems; none means done. */
  finish(sketch: Sketch): readonly SketchProblem[];
  /** The sheet opened or closed (the editor hides its own panels behind it). */
  shown?(open: boolean): void;
  /** Given, the sheet sits in this element as part of a page instead of over the editor: it only takes taps (a space or a
   * board picked and changed), so the page still scrolls over it, and it frames the piece whenever its size changes. */
  readonly inline?: HTMLElement | undefined;
  /** The drawing changed by a choice made in the sheet (not by `set`). */
  changed?(): void;
}
