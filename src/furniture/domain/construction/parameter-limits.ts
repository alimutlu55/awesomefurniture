import { piecefronts, type PiecefrontsResult } from '../drawings/fronts';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import { fixedPanelScrew } from '../../../catalogue/domain/hardware/fixed-panel-screw';
import { DRAWER_LOCK_ENTRY, NAIL_ENTRY, SCREW_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';
import { carcassThicknessMm } from '../../../catalogue/domain/make/board-values';
import { pieceHardwareLimits, hasGlassFronts, type HardwareThicknessRecord } from '../hardware/piece-hardware';
import type { HardwareEntry, MountTarget } from '../../../catalogue/domain/hardware/hardware-types';
import type { ParameterDefinition, ParameterDesign, ParameterRange } from '../../../catalogue/domain/construction/parameter-types';
import { fromMillimetres } from '../../../basics/domain/construction/parameter-units';
import { allows, limitEnds, limitText } from '../../../catalogue/domain/construction/parameter-limit';
import type { MethodRegistry } from '../../../catalogue/domain/construction/method-registry';
import { methodLimitsFor, type VariantOf } from './piece-methods';
import { pieceVariant } from '../../../catalogue/domain/hardware/piece-variants';
import { METHODS } from './methods';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
type HardwareLimitInput = HardwareThicknessRecord | HardwareEntry;
type HardwareFor = (studioCtx: StudioContext, design: ParameterDesign, layout?: PiecefrontsResult) => readonly HardwareLimitInput[];
/** What a range is worked out from. `key` brings the piece's method limits (B28) and its hardware's heights (B85); a board range asked without one
 * (a stock selection) is limited by the hardware alone. */
type RangeDefinition = Pick<ParameterDefinition, 'boards' | 'platform' | 'range' | 'unit'> & { readonly key?: string };
interface ThicknessLimit extends ParameterRange { readonly key: string; readonly sizeLabel?: string }

export interface LimitedParameterRange extends ParameterRange {
  readonly limitedBy?: { readonly min?: string; readonly max?: string };
}

export function thicknessLimitText({ min, max }: ThicknessLimit): string {
  return Number.isFinite(max) ? `${min}–${max} mm` : `at least ${min} mm`;
}

/** The carcass board a fixed panel's screw passes through first: the piece's own stock, whole millimetres. */
export const fixedPanelThroughMm = (studioCtx: StudioContext, design: ParameterDesign) => carcassThicknessMm(studioCtx, design);

/** The entries with the tightest bounds, in piece order when entries tie. `fixedPanelThroughMm`, for a screwed-on
 * fixed panel: the carcass board its screw passes through first. */
export function hardwareThicknessLimits(entries: readonly HardwareLimitInput[], boards: readonly MountTarget[], fixedPanelThroughMm?: number) {
  const limits: ThicknessLimit[] = entries
    .filter(entry => entry.mountsOn.some(role => boards.includes(role)))
    .map(entry => ({ key: entry.key, ...('boardThicknessMm' in entry ? entry.boardThicknessMm : entry.rules.boardThicknessMm) }));
  if (fixedPanelThroughMm !== undefined && entries.some(entry => entry.key === SCREW_ENTRY.key)) limits.push(fixedPanelScrew(fixedPanelThroughMm));
  let lower: ThicknessLimit | undefined, upper: ThicknessLimit | undefined;
  for (const limit of limits) {
    if (limit.min > (lower?.min ?? -Infinity)) lower = limit;
    if (limit.max < (upper?.max ?? Infinity)) upper = limit;
  }
  return { min: lower?.min ?? -Infinity, max: upper?.max ?? Infinity, lower, upper };
}

export function parameterHardwareLimits(
  studioCtx: StudioContext, parameter: RangeDefinition, design: ParameterDesign, hardwareFor: HardwareFor = pieceHardwareLimits,
) {
  const roles = parameter.boards ?? [];
  if (!roles.length) return hardwareThicknessLimits([], []);
  const kitchenFront = isKitchen(design) && roles.some(role => role === 'front' || role === 'door');
  const installation = kitchenFront ? installationKind(design) : undefined;
  const glass = kitchenFront && hasGlassFronts(studioCtx, design);
  const layout = kitchenFront && !installation && !glass ? piecefronts(studioCtx, design) : undefined;
  const fronts = layout?.fronts.filter(front => !front.own && front.opens !== 'open');
  // Kitchen front stock is selected by one decor. Glass uses its own fittings.
  const noFrontStock = kitchenFront && (glass || (!installation && !fronts?.length));
  const boards = noFrontStock ? roles.filter(role => role !== 'front' && role !== 'door') : roles;
  if (!boards.length) return hardwareThicknessLimits([], []);
  const fixedPanel = kitchenFront && !noFrontStock
    && (installation === 'filler' || !!fronts?.some(front => front.opens === 'fixed'));
  // Drawer-box wall stock is carried by runners and box joints; nails and locks belong to the 6 mm bottom.
  const drawerWalls = boards.length === 1 && boards[0] === 'drawer-box';
  const entries = hardwareFor(studioCtx, design, layout);
  const relevant = drawerWalls
    ? entries.filter(entry => entry.key !== NAIL_ENTRY.key && entry.key !== DRAWER_LOCK_ENTRY.key)
    : entries;
  return hardwareThicknessLimits(relevant, boards, fixedPanel ? fixedPanelThroughMm(studioCtx, design) : undefined);
}

/**
 * The values a piece can be built with: the platform range, narrowed by the entry's rule, then by each of the piece's
 * method limits in turn (`methodLimitsFor`: a method's limit on this key, a range's ends or a list's lowest and highest,
 * then the height of the hardware a method names, B85), then by the hardware's board thickness. `limitedBy` names what
 * set an end: a method by its label (`Plinth frame`), a hardware height by its variant's name (`Sockel 120`), board
 * thickness by the hardware's key. `variantOf` finds the piece's variant of a hardware entry.
 */
export function rangeForParameter(
  studioCtx: StudioContext, parameter: RangeDefinition, design: ParameterDesign, hardwareFor: HardwareFor = pieceHardwareLimits,
  methods: MethodRegistry = METHODS, variantOf: VariantOf = pieceVariant,
): LimitedParameterRange {
  const { min, max } = parameter.platform;
  const rule = parameter.range?.(design, { min, max }, studioCtx);
  const base = { min: Math.max(min, rule?.min ?? min), max: Math.min(max, rule?.max ?? max) };
  const byMethod: { min?: string; max?: string } = {};
  const limits = parameter.key === undefined ? [] : methodLimitsFor(studioCtx, design, { key: parameter.key, unit: parameter.unit }, methods, variantOf);
  for (const { limit: methodLimit, label } of limits) {
    const ends = limitEnds(methodLimit);
    if (ends.min > base.min) { base.min = ends.min; byMethod.min = label; }
    if (ends.max < base.max) { base.max = ends.max; byMethod.max = label; }
  }
  const limit = parameterHardwareLimits(studioCtx, parameter, design, hardwareFor);
  const low = fromMillimetres(limit.min, parameter.unit), high = fromMillimetres(limit.max, parameter.unit);
  const lower = (low > base.min || low > high ? limit.lower?.key : undefined) ?? byMethod.min;
  const upper = (high < base.max || low > high ? limit.upper?.key : undefined) ?? byMethod.max;
  return {
    min: Math.max(base.min, low), max: Math.min(base.max, high),
    ...(lower || upper ? { limitedBy: { ...(lower ? { min: lower } : {}), ...(upper ? { max: upper } : {}) } } : {}),
  };
}

/** Whether `value` is the parameter's `off` (the part left out), which every piece it applies to can be built with when
 * the platform range holds it. */
export function isOff(parameter: Pick<ParameterDefinition, 'off' | 'platform'>, value: number): boolean {
  const { off, platform } = parameter;
  return off !== undefined && Math.abs(value - off) <= 1e-9 && off >= platform.min && off <= platform.max;
}

/** A value a piece's methods or hardware cannot build (B32): what sets the limit, and the value against it. */
export interface MethodLimitBreach {
  /** What sets the limit: a method's label (`Plinth frame`) or a hardware variant's name (`Sockel 120`). */
  readonly label: string;
  /** The value against the limit, as the profile check writes it: "16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)". */
  readonly text: string;
}

/**
 * The first of the piece's method limits (`methodLimitsFor`: a method's own, then its hardware's height) that `value`
 * lies outside, with its text; `undefined` when every limit allows it or the value is the parameter's `off`. Only what a
 * method or a piece of hardware builds: the platform's and the business's ranges are not buildability (D3). The profile
 * check (`parameterDefaultsBuildOnMethods`) and the `methodLimits` manufacturing rule both read it, so the text is built
 * once.
 */
export function methodLimitBreach(
  studioCtx: StudioContext, design: ParameterDesign, parameter: Pick<ParameterDefinition, 'key' | 'unit' | 'off' | 'platform'>,
  value: number, registry: MethodRegistry = METHODS, variantOf: VariantOf = pieceVariant,
): MethodLimitBreach | undefined {
  if (isOff(parameter, value)) return undefined;
  const found = methodLimitsFor(studioCtx, design, parameter, registry, variantOf).find(limit => !allows(limit.limit, value));
  if (!found) return undefined;
  const { min, max } = limitEnds(found.limit), { unit } = parameter;
  const ends = found.limit.kind === 'list' ? limitText(found.limit, unit) : max === Infinity ? `${min} ${unit} or more` : `${min}–${max} ${unit}`;
  const none = parameter.off === undefined ? '' : `; ${parameter.off} for none`;
  return { label: found.label, text: `${value} ${unit} cannot be built on ${found.label} (${ends}${none})` };
}
