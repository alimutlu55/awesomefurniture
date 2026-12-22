import type { createDesignCommands } from '../commands/design-commands';
import type { createSceneCommands } from '../commands/scene-commands';
import type { EditorCabinet, EditorScene, EditorState } from '../projects/editor-scene';
import type { StudioContext } from '../../domain/catalog/studio-context';
import type { CreditCurrency } from '../../domain/credits/credit-catalog';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import type { FittingKind } from '../../domain/wardrobe/fittings';
import type { EditorItem } from '../../domain/wardrobe/editor-design';
import type { FieldChoices } from '../../domain/construction/field-choices';

/**
 * The shapes of a spec's steps (spec-steps.ts, setting-steps.ts): one action a person does to a piece, its fields as
 * they are checked and offered (`design_actions` reads them for a part), and what it runs.
 */
export interface StepOffer {
  readonly offersFitting: (kind: string) => boolean;
  readonly fittingLimit: readonly FittingKind[] | undefined;
  /** The studio context: what the business offers and knows, and how a piece may be built (`build-method`). */
  readonly studioCtx: StudioContext;
  readonly limits: ParameterLimits;
  /** What the prices an agent is told are in (what a quality level costs); absent where the studio shows none. */
  readonly prices?: CreditCurrency | undefined;
}

/** The step's fields as given so far, for a choice whose names follow another field (a handle's sizes follow its kind) or the
 * part it is of (`fitting`, by number from 1). */
export type GivenFields = Readonly<Record<string, unknown>>;

/** A field of a step, as the guide names it and as it is checked before the command runs. */
export type StepField =
  /** A bay by number, 1 the left one, as the report lists `sections`. */
  | { readonly is: 'bay' }
  /** A fitting of that bay by number, 1 the first the report lists in the section. */
  | { readonly is: 'fitting' }
  /** A door by its opening, `"bay.row"` counted from 0 as `fronts.leaves` is keyed and the report lists `doors`
   * (`"0.0"`: the left bay's lowest). */
  | { readonly is: 'door' }
  /** A loose board (a shelf board or a partition) by number, 1 the first the report lists in `boards`. */
  | { readonly is: 'board' }
  | { readonly is: 'number'; readonly what: string; readonly min: number; readonly max: number; readonly optional?: true;
    /** Whether this fitting has it at all (a drawer has no baskets to count): not offered where it has not. */
    readonly has?: (item: EditorItem) => boolean;
    /** What this piece takes, where it is narrower than min–max: a range, or a list of the values allowed (B76). */
    readonly range?: (design: EditorState, offer: StepOffer) => FieldChoices }
  | { readonly is: 'choice'; readonly what: string; readonly of: (design: EditorState, offer: StepOffer, bay: number, given: GivenFields) => readonly string[];
    /** Also accept numeric catalog values for choices that mix numbers and names, such as handle centres and "full". */
    readonly acceptNumber?: true;
    /** The names it takes on every piece, for the guide; left out where they depend on the piece (answered when wrong). */
    readonly names?: readonly string[]; readonly optional?: true; readonly has?: (item: EditorItem) => boolean;
    /** Said where a piece has nothing of this to choose from, in place of a list of nothing. */
    readonly none?: string;
    /** The catalog topic that describes its names (a finish, a handle), for an agent to read what each is. */
    readonly topic?: string;
    /** What choosing a name leads to on this piece where it is not what the name says (a door style its fronts' finish
     * is not made in): by name, for the actions tool to say before it is chosen. */
    readonly notes?: (design: EditorState, offer: StepOffer, door?: string) => Readonly<Record<string, string>>;
    /** The names it does not offer on this piece now, each with why (a door layout no space takes): said by the
     * actions tool beside the values, and in the refusal of one. */
    readonly refused?: (design: EditorState, offer: StepOffer, bay: number, given: GivenFields) => Readonly<Record<string, string>> };

/** The piece a step runs on, standing in its room: the steps that are room commands (how it stands, a kitchen setting) need it. */
export interface PieceContext {
  readonly scene: EditorScene;
  readonly cabinet: EditorCabinet;
  readonly commands: ReturnType<typeof createSceneCommands>;
  /** Forgets what the room's commands said, and what they said last since: why one refused. */
  readonly listen: () => void;
  readonly heard: () => string | undefined;
  /** Says what a step did otherwise than it was asked, though it was done: told in the answer, and in the piece's warnings. */
  readonly tell?: (said: string) => void;
}

export interface StepRun {
  readonly design: EditorState;
  readonly commands: ReturnType<typeof createDesignCommands>;
  readonly offer: StepOffer;
  /** The step's fields, checked: a bay, a fitting and a board as indexes from 0; a door's opening, and its first leaf. */
  readonly at: { readonly bay: number; readonly fitting: number; readonly board: number; readonly door: string; readonly leaf: string;
    /** The door was given as one leaf ("bay.row.leaf"), not its whole opening. */
    readonly leafGiven: boolean };
  readonly value: Readonly<Record<string, string | number>>;
  /** The piece in its room, for the steps that need it (`room: true`). */
  readonly piece?: PieceContext | undefined;
}

export interface SpecStepDef {
  readonly key: string;
  /** What it does, for the guide: one line, in the editor's words. */
  readonly does: string;
  readonly fields: Readonly<Record<string, StepField>>;
  /** The person's tools this step stands for, as `part:tool` (`PART_TOOLS` in contextual-actions.js). */
  readonly tools: readonly string[];
  /** What a person does with their hands where no tool stands for it: a drag, a typed size on the part itself. */
  readonly hand?: string;
  /** Whether it is done to the part it names (a width, to a shelf board and not a partition): true, or why not. Checked
   * before it runs, and said by the actions tool for that part. */
  readonly fits?: (design: EditorState, at: StepRun['at'], offer: StepOffer) => true | string;
  /** An example's values for this part as it stands (where it is, the size it has), for the actions tool: real numbers
   * of this piece, never a field's least. */
  readonly sample?: (design: EditorState, at: StepRun['at'], offer: StepOffer) => Readonly<Record<string, string | number>>;
  /** Whether it is done to this piece at all: true, or why not (a kitchen setting on a wardrobe). Left out: every piece. */
  readonly applies?: (design: EditorState, offer: StepOffer) => true | string;
  /** Whether a piece of this kind ever takes it (a kitchen setting, on a kitchen unit): left out, every kind. The actions
   * tool leaves out what a piece's kind never takes, and lists what it cannot take now with `applies`' reason. */
  readonly offeredOn?: (design: EditorState) => boolean;
  /** It has Auto design set something out: run for a design a person already has, never offered to an assistant (agent-planning.ts). */
  readonly plans?: true;
  /** It sets a value (a finish, a style, how it stands): asked for what the piece already is, it is done, not refused. */
  readonly sets?: true;
  /** Whether the piece already is what this step asks for: then it is done too, not refused. */
  readonly already?: (step: Pick<StepRun, 'design' | 'at' | 'value' | 'offer'>) => boolean;
  /** It is a command on the piece in its room (how it stands, a kitchen setting): run only with the piece's room. */
  readonly room?: true;
  run(step: StepRun): void;
}
