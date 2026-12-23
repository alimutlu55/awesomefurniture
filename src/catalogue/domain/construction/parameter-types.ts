import type { MountTarget } from '../hardware/hardware-types';
import type { BoardDecorSKU } from '../materials/decor-types';
import type { BoardStockRole } from '../../../design/domain/make/make-construction';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { ParameterUnit } from '../../../basics/domain/construction/parameter-units';
import type { ParameterGroupKey } from './parameter-groups';

import type { StudioContext } from '../studio-context';
/** Where a value may be set: a business's default, one piece, one part (a shelf or divider). */
export type ParameterLevel = 'business' | 'piece' | 'part';
export interface ParameterRange { readonly min: number; readonly max: number }
export interface PlatformRange extends ParameterRange { readonly step: number }
/** What a parameter reads: a piece's design. */
export type ParameterDesign = EditorDesign;
export type ParameterAssignRejectReason = 'outside-range' | 'missing-stock' | 'does-not-fit';
export interface ParameterAssignContext {
  /** Offered material stocks when assigning a stock-backed board parameter (e.g. from catalog stamping). */
  readonly materials?: readonly BoardDecorSKU[] | undefined;
  /** Optional callback invoked with the specific rejection reason when assignment returns null. */
  readonly onReject?: ((reason: ParameterAssignRejectReason, message: string) => void) | undefined;
}

/** How a value is shown and typed: a `length` follows the studio's length unit; a `stock` thickness is a material's
 * board stock (D4) and stays in whole millimetres in every unit. */
export type ParameterMeasure = 'length' | 'stock';

/** Parameters merged into one (C4: the cutlery and pan drawers' heights into the drawer's), as a profile written before
 * is read (`catalog/profile-merges.ts`): the merged keys' ranges join this one's; a kind this one states no default for
 * takes the least (`defaults: 'least'`) or most of theirs, else (`from`, in a profile written before the merge) the default of another kind it states. */
export interface ParameterMerges {
  readonly keys: readonly string[];
  readonly defaults: 'least' | 'most';
  readonly from?: Readonly<Record<string, string>>;
}

export interface ParameterDefinition<Key extends string = string> {
  readonly key: Key;
  readonly formerKeys?: readonly string[];
  readonly merges?: ParameterMerges;
  /** Added after profiles were written (C5: where a hung sideboard hangs): a profile that states no choice for it is read
   * as stating its platform range and these defaults, the registries' own (catalog/profile-sections.ts; checked equal to
   * the registries' profile by test), so a profile saved before still opens as it did. */
  readonly addedLater?: { readonly defaults: Readonly<Record<string, number>> };
  readonly unit: ParameterUnit;
  /** What the saved format and the domain accept. A business may only choose inside it. */
  readonly platform: PlatformRange;
  readonly levels: readonly ParameterLevel[];
  /** Hardware fixing into these board roles can narrow the range. */
  readonly boards?: readonly MountTarget[];
  /** The value the design saved, read where it is saved today; undefined when it saved none. */
  readonly saved: (design: ParameterDesign, studioCtx: StudioContext) => number | undefined;
  /** The value when nothing is saved: today's own function, never a retyped number. */
  readonly fallback: (design: ParameterDesign, studioCtx: StudioContext) => number;
  /** Apply the piece-level edit without mutating its input. Null means the piece cannot take it. */
  readonly assign?: (design: ParameterDesign, value: number, studioCtx: StudioContext, context?: ParameterAssignContext) => ParameterDesign | null;
  /** A value a business sets and a piece's creator reads when it makes a new one (a preset's own size, where a wall
   * unit hangs): never stamped, never saved, no editor field (B51). */
  readonly readAtCreation?: true;
  /** Narrows the platform range for one piece (a grille no wider than the unit, the heights a unit is made in). */
  readonly range?: (design: ParameterDesign, platform: ParameterRange, studioCtx: StudioContext) => ParameterRange;
  /** The value that leaves the part out (`plinthHeight`: 0, no plinth). On every piece the parameter applies to it is
   * buildable whatever the entry's rule, the piece's methods and its hardware say, when the platform range holds it;
   * whether a business offers it is its own limit's (`ParameterLimits.refusal`). */
  readonly off?: number;
  /** The key of a parameter this one may not exceed (a lowest height under its highest): a business's defaults and range
   * are checked as a pair (catalog/parameters-section.ts). */
  readonly atMost?: string;
  /** Whether the setting exists for this piece. Ask the unit, the module or a trait, never a list of kinds. */
  readonly appliesTo: (design: ParameterDesign, studioCtx: StudioContext) => boolean;
  /** The section of a business's form it sits in (`parameter-groups.ts`). */
  readonly group: ParameterGroupKey;
  /** The editor field's label, word for word. */
  readonly label: string;
  /** False for a saved setting that has no editor field. */
  readonly field?: boolean;
  /** The board-stock role whose material stock this value is (D4): the carcass, shelf, drawer, back or front board. */
  readonly stock?: BoardStockRole;
  /** How the value is shown. Default: `stock` for a stock thickness saved in whole millimetres, else `length` (a stock
   * thickness saved in centimetres, the kitchen front, is a length field today). */
  readonly measure?: ParameterMeasure;
  /** One plain sentence a workshop owner understands: what the value sets and where it shows on the piece. */
  readonly help: string;
  /** What a piece reads when it saves no value, where that is a rule of its own rather than a number (the front material's
   * stock, the grille's switch): one plain sentence. Only such an entry takes the stated default `"unsaved"` in a business's
   * profile (B91), which leaves new pieces saving nothing; a stated number on it is always written, with its stock role. */
  readonly unsaved?: string;
  /** The saved format raises an older value below the platform minimum to it ('raise'), or refuses the file ('reject', the default). */
  readonly belowMin?: 'reject' | 'raise';
  /** A saved 0 means "not set" and stays 0 when the format raises values below the minimum. */
  readonly zeroMeansUnset?: boolean;
}

export type Parameter<Key extends string = string> = Readonly<Omit<ParameterDefinition<Key>, 'field' | 'belowMin' | 'measure'>>
  & { readonly field: boolean; readonly belowMin: 'reject' | 'raise'; readonly measure: ParameterMeasure };

export interface LimitedParameterRange extends ParameterRange {
  readonly limitedBy?: { readonly min?: string; readonly max?: string };
}
