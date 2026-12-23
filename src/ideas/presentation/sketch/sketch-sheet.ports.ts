import type { Sketch } from '../../../design/domain/sketch/sketch';
import type { SketchProblem } from '../../../furniture/domain/sketch/sketch-rules';
import type { SketchCheck } from '../../application/commands/sketch-commands';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** Explicit dependencies of the sketch sheet: a piece drawn from the front, over the editor. */
export interface SketchSheetPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly dom: Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom').createEditorDom>, '$' | 'document'>;
  readonly lifetime: Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'frame' | 'observe' | 'timeout' | 'cleanup'>;
  /** The design a sketch makes and its problems, kept as the piece being redrawn has it (materials, front style). */
  check(sketch: Sketch): SketchCheck;
  /** Puts the sketch into the editor: a new piece, or the piece it redraws. Returns its problems; none means done. */
  finish(sketch: Sketch): readonly SketchProblem[];
  /** The sheet opened or closed (the editor hides its own panels behind it). */
  shown?(open: boolean): void;
  /** What the business offers: the ready-made sketches shown and the fittings a space can take (B23). */
  readonly offer: import('../../domain/sketch/sketch-catalog-offer').SketchOffer;
  /** The size a new storage piece of a preset starts at under the business (B53): the storage templates' sizes. */
  readonly startOf: import('../../domain/sketch/sketch-catalog').StartOf;
  /** The boards a dropped template is drawn with: those of a new piece of its storage preset (B75), else of the piece the
   * sketch makes without one (a new wardrobe, or the piece being redrawn). */
  boardsOf(preset?: string): { readonly boardThickness: number; readonly plinthHeight: number };
  /** What the business lets the piece's corners be (corner-commands.ts): none offered, and nothing about corners shows. */
  cornerOffer(design: import('../../../design/domain/wardrobe/editor-design').EditorDesign): import('../../../furniture/application/commands/corner-commands').CornerOffer;
}
