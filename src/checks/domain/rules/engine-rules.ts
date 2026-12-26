import type { SlidingFronts } from '../../../design/domain/wardrobe/front-settings';
import type { Construction } from '../../../design/domain/make/make-construction';
import type { BuildModel } from '../../../build/domain/build-model';
import type { HeightFor } from '../../../design/domain/ergonomics/working-heights';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * One rule engine for everything that can be wrong with a design: whether it can be manufactured, drilled and
 * assembled, and whether it carries what is planned for it. Each concern is a rule pack (one module in this folder, one
 * line in RULE_PACKS in rule-packs.ts) that reads the build model and returns findings in one shape: how serious, what
 * and why, where on the model, what was measured against which limit, and the fixes the editor can apply.
 *
 * Findings are data, never markup: the presentation writes them, the planner and agents read them.
 */

export type Severity = 'blocking' | 'warning' | 'advice';
export const SEVERITIES: readonly Severity[] = ['blocking', 'warning', 'advice'];

export type RulePackKey = 'manufacturing' | 'drilling' | 'buildability' | 'engineering' | 'clearance' | 'comfort' | 'practice';

/** A change the editor can make for a finding. */
export type FixAction =
  /** Select the piece and frame it. */
  | { readonly kind: 'select-piece'; readonly piece: number }
  /** Split bay `bay` (from 0 on the left) in two with a partition under its middle, or in `parts` equal bays, each with its layout. */
  | { readonly kind: 'split-bay'; readonly piece: number; readonly bay: number; readonly parts?: number }
  /** Cut the shelves of bay `bay` from the thinnest board that holds what stands on them (physics/thicker-shelves.ts). */
  | { readonly kind: 'thicker-shelves'; readonly piece: number; readonly bay: number }
  /** Cut the piece's top `thicknessMm` thick: the thinnest that holds what stands or sits on it (physics/thicker-top.ts). */
  | { readonly kind: 'thicker-top'; readonly piece: number; readonly thicknessMm: number }
  /** Build the piece with other joints or another back. */
  | { readonly kind: 'set-construction'; readonly piece: number; readonly construction: Partial<Construction> }
  /** Give the piece's bays these widths (cm, left to right): a partition moved, or a bay moved along the front. `moved`:
   * the bay it is for and the neighbours that give it its width, where no other bay changes. */
  | { readonly kind: 'set-bay-widths'; readonly piece: number; readonly widths: readonly number[]; readonly moved?: { readonly bay: number; readonly from: readonly number[] } }
  /** Change the piece's sliding doors (front-settings.ts SlidingFronts): another leaf count. */
  | { readonly kind: 'set-sliding'; readonly piece: number; readonly sliding: SlidingFronts }
  /** Raise fitting `item` of bay `bay` by `by` cm in its space. */
  | { readonly kind: 'raise-item'; readonly piece: number; readonly bay: number; readonly item: number; readonly by: number }
  /** Resize the piece along one axis (cm), as its size fields do. */
  | { readonly kind: 'set-size'; readonly piece: number; readonly axis: 'w' | 'h' | 'd'; readonly value: number }
  /** Bring fittings `items` of bay `bay`, the lowest first, down until their tops are `top` cm over the inside floor (geometry/wardrobe-rules/
   * lowered-fitting.ts). */
  | { readonly kind: 'lower-fitting'; readonly piece: number; readonly bay: number; readonly items: readonly number[]; readonly top: number }
  /** Change the rail of fitting `item` for one that pulls down to within `reach` cm of the piece's foot. */
  | { readonly kind: 'pull-down-rail'; readonly piece: number; readonly bay: number; readonly item: number; readonly reach: number }
  /** Hang the piece with its underside `y` cm over the room's floor. */
  | { readonly kind: 'hang-at'; readonly piece: number; readonly y: number }
  /** Make the piece, or the whole kitchen it is part of, `to` cm high (catalog/height-steps.ts). */
  | { readonly kind: 'fit-height'; readonly piece: number; readonly what: HeightFor; readonly to: number }
  /** Put a filler strip `width` cm wide on one side of the piece (wardrobe/wall-strips.ts). */
  | { readonly kind: 'wall-strip'; readonly piece: number; readonly side: 'left' | 'right'; readonly width: number }
  /** Hang the door `leaf` (front-styles.ts leafKey) on its other side: its hinges go to `side`, its handle to the edge they left. */
  | { readonly kind: 'hang-door'; readonly piece: number; readonly leaf: string; readonly side: 'left' | 'right' }
  /** Leave out the floor board of bay `bay`: open to the room's floor. */
  | { readonly kind: 'bay-floor'; readonly piece: number; readonly bay: number }
  /** Stand the piece, with what moves as one with it (an island's cabinets), at these places on the floor (cm, degrees). */
  | { readonly kind: 'move-pieces'; readonly piece: number; readonly to: readonly PlacedAt[] }
  /** Put a sink or hob at the nearest place on a worktop with board all round it and room for it in the cabinet under it: that
   * place, and how wide it is there where that changes too (worktop-commands.ts). */
  | { readonly kind: 'onto-worktop'; readonly piece: number; readonly place: { readonly x: number; readonly z: number; readonly turn: number }; readonly width?: number }
  /** Hang a hood over the middle of its hob: that place, and how high where that changes too (hood-commands.ts). */
  | { readonly kind: 'over-hob'; readonly piece: number; readonly place: { readonly x: number; readonly z: number; readonly turn: number }; readonly y?: number }
  /** Put a base cabinet under a sink or hob that has no worktop to go to (worktop-commands.ts). */
  | { readonly kind: 'cabinet-under'; readonly piece: number }
  /** Fit the piece between the walls it stands between, with filler strips (layout/application/commands/fill-commands.ts). */
  | { readonly kind: 'fit-between-walls'; readonly piece: number };

/** Where a piece is moved to: the middle of its footprint and the way it faces. */
export interface PlacedAt { readonly piece: number; readonly x: number; readonly z: number; readonly angle: number }

export interface Fix { readonly label: string; readonly action: FixAction }

export interface Measure { readonly value: number; readonly unit: 'mm' | 'kg' | '%' }

export interface EngineFinding {
  /** Stable across evaluations of the same model. */
  readonly id: string;
  readonly pack: RulePackKey;
  readonly severity: Severity;
  /** What is wrong, in a short sentence ("W1 Shelf bends 4.6 mm under 18 kg"). */
  readonly title: string;
  /** The rule it breaks and why it matters. */
  readonly why: string;
  /** The piece (scene id) and its mark on the drawings; the board in its Make board list. */
  readonly piece?: number | undefined;
  /** Every piece it is about, where that is more than one. */
  readonly pieces?: readonly number[] | undefined;
  readonly mark?: string | undefined;
  readonly board?: number | undefined;
  readonly measured?: Measure | undefined;
  readonly limit?: Measure | undefined;
  readonly fixes: readonly Fix[];
}

export interface RulePack {
  readonly key: RulePackKey;
  readonly label: string;
  readonly evaluate: (model: BuildModel, studioCtx: StudioContext) => readonly EngineFinding[];
}

export interface Evaluation {
  readonly revision: string;
  readonly findings: readonly EngineFinding[];
  /** No blocking finding: the design may be issued for manufacture. */
  readonly ready: boolean;
  readonly counts: Readonly<Record<Severity, number>>;
}

const RANK: Readonly<Record<Severity, number>> = { blocking: 0, warning: 1, advice: 2 };

/** Runs every pack over the model: findings most serious first, in a stable order within a severity. */
export function evaluateRules(studioCtx: StudioContext, model: BuildModel, packs: readonly RulePack[]): Evaluation {
  const findings = packs.flatMap(p => p.evaluate(model, studioCtx)).map((f, i) => ({ f, i }))
    .sort((a, b) => RANK[a.f.severity] - RANK[b.f.severity] || a.i - b.i).map(x => x.f);
  const counts = { blocking: 0, warning: 0, advice: 0 };
  for (const f of findings) counts[f.severity]++;
  return { revision: model.revision, findings, ready: counts.blocking === 0, counts };
}

/** The piece's scene id and mark for a mark on the drawings. */
export function pieceOfMark(model: BuildModel, mark: string | undefined): { piece?: number; mark?: string } {
  const placed = mark ? model.placed.find(p => p.mark === mark) : undefined;
  return placed ? { piece: placed.id, mark: placed.mark } : mark ? { mark } : {};
}

/** The fix that selects a piece, for every finding about one. */
export const showPiece = (piece: number): Fix => ({ label: 'Show', action: { kind: 'select-piece', piece } });
