import type { DrawingInput } from '../../../furniture/domain/placed-piece';
import type { HeightStep } from '../../../layout/domain/catalog/height-steps';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { BuildModel, BuiltPiece } from '../../../build/domain/build-model';
import type { Fix } from './engine-rules';

/** What a comfort rule reads: the home as it is built. */
export interface ComfortContext {
  readonly studioCtx: StudioContext;
  readonly model: BuildModel;
  readonly input: DrawingInput;
  /** Whether a piece builds as well as now with `design`: no fault in it that was not there. A fix is offered only then. */
  readonly builds: (piece: BuiltPiece, design: EditorDesign) => boolean;
}

/** What a rule found: a sentence, why, and how to put it right. */
export interface ComfortNote {
  readonly piece: BuiltPiece;
  /** Where on the piece, where a piece can have more than one (its bay). */
  readonly at?: number;
  readonly title: string;
  readonly why: string;
  /** How high it is (cm), and the most it should be; none where it is a least it is under. */
  readonly measured: number;
  readonly limit?: number;
  /** What puts it right, worked out only when it is asked for: a way is tried on the piece first, which takes far longer
   * than finding what is wrong. */
  readonly help: () => ComfortHelp;
}
export interface ComfortHelp {
  readonly fixes: readonly Fix[];
  /** What the way there leaves to say, after `why`. */
  readonly more?: string;
}

/** One thing that can be uncomfortable: `measures` says what is held against what. */
export interface ComfortRule {
  readonly key: string;
  readonly measures: string;
  readonly evaluate: (context: ComfortContext) => readonly ComfortNote[];
}

export const cmText = (cm: number) => `${Math.round(cm * 10) / 10} cm`;
/** The button that sets a kitchen, a desk or a bench to a height. */
export const setHeight = (piece: number, { what, to }: HeightStep): Fix => ({ label: `Set it to ${cmText(to)}`, action: { kind: 'fit-height', piece, what, to } });
