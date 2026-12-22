import type { HeightStep } from '../../catalog/height-steps';
import type { HomePerson } from '../../ergonomics/comfort';
import type { EditorDesign } from '../../wardrobe/editor-design';
import type { DrawingInput } from '../../drawings/room-pieces';
import type { StudioContext } from '../../catalog/studio-context';
import type { BuildModel, BuiltPiece } from '../build-model';
import type { Fix } from './engine-rules';

/** What a comfort rule reads: the home as it is built, and who it is for. */
export interface ComfortContext {
  readonly studioCtx: StudioContext;
  readonly model: BuildModel;
  readonly input: DrawingInput;
  readonly person: HomePerson | undefined;
  /** Whether a piece builds as well as now with `design`: no fault in it that was not there. A fix is offered only then. */
  readonly builds: (piece: BuiltPiece, design: EditorDesign) => boolean;
}

/** What a rule found: a sentence, why, and what puts it right. */
export interface ComfortNote {
  readonly piece: BuiltPiece;
  /** Where on the piece, where a piece can have more than one (its bay). */
  readonly at?: number;
  readonly title: string;
  readonly why: string;
  /** How high it is (cm), and the most it should be; none where it is a least it is under. */
  readonly measured: number;
  readonly limit?: number;
  readonly fixes: readonly Fix[];
}

/** One thing that can be uncomfortable: `measures` says what is held against what. */
export interface ComfortRule {
  readonly key: string;
  readonly measures: string;
  readonly evaluate: (context: ComfortContext) => readonly ComfortNote[];
}

export const cmText = (cm: number) => `${Math.round(cm * 10) / 10} cm`;
/** For whom a height is worked out, as the end of a sentence. */
export const forWhom = (person: HomePerson | undefined, tall: number) => person?.height === undefined ? 'for most people' : `for a person ${cmText(tall)} tall`;
/** The button that sets a kitchen, a desk or a bench to a height. */
export const setHeight = (piece: number, { what, to }: HeightStep): Fix => ({ label: `Set it to ${cmText(to)}`, action: { kind: 'fit-height', piece, what, to } });
