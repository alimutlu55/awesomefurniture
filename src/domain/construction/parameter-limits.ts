import { piecefronts, type PiecefrontsResult } from '../drawings/fronts';
import { isKitchen } from '../furniture/furniture-module';
import { installationKind } from '../kitchen/kitchen-units';
import { fixedPanelScrew } from '../hardware/fixed-panel-screw';
import { DRAWER_LOCK_ENTRY, NAIL_ENTRY, SCREW_ENTRY } from '../hardware/hardware-registry';
import { carcassThicknessMm } from '../make/board-values';
import { pieceHardwareLimits, hasGlassFronts, type HardwareThicknessRecord } from '../hardware/piece-hardware';
import type { HardwareEntry, MountTarget } from '../hardware/hardware-types';
import type { ParameterDefinition, ParameterDesign, ParameterRange } from './parameter-types';
import { fromMillimetres } from './parameter-units';

type HardwareLimitInput = HardwareThicknessRecord | HardwareEntry;
type HardwareFor = (design: ParameterDesign, layout?: PiecefrontsResult) => readonly HardwareLimitInput[];
type RangeDefinition = Pick<ParameterDefinition, 'boards' | 'platform' | 'range' | 'unit'>;
interface ThicknessLimit extends ParameterRange { readonly key: string; readonly sizeLabel?: string }

export interface LimitedParameterRange extends ParameterRange {
  readonly limitedBy?: { readonly min?: string; readonly max?: string };
}

export function thicknessLimitText({ min, max }: ThicknessLimit): string {
  return Number.isFinite(max) ? `${min}–${max} mm` : `at least ${min} mm`;
}

/** The carcass board a fixed panel's screw passes through first: the piece's own stock, whole millimetres. */
export const fixedPanelThroughMm = (design: ParameterDesign) => carcassThicknessMm(design);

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
  parameter: RangeDefinition, design: ParameterDesign, hardwareFor: HardwareFor = pieceHardwareLimits,
) {
  const roles = parameter.boards ?? [];
  if (!roles.length) return hardwareThicknessLimits([], []);
  const kitchenFront = isKitchen(design) && roles.some(role => role === 'front' || role === 'door');
  const installation = kitchenFront ? installationKind(design) : undefined;
  const glass = kitchenFront && hasGlassFronts(design);
  const layout = kitchenFront && !installation && !glass ? piecefronts(design) : undefined;
  const fronts = layout?.fronts.filter(front => !front.own && front.opens !== 'open');
  // Kitchen front stock is selected by one decor. Glass uses its own fittings.
  const noFrontStock = kitchenFront && (glass || (!installation && !fronts?.length));
  const boards = noFrontStock ? roles.filter(role => role !== 'front' && role !== 'door') : roles;
  if (!boards.length) return hardwareThicknessLimits([], []);
  const fixedPanel = kitchenFront && !noFrontStock
    && (installation === 'filler' || !!fronts?.some(front => front.opens === 'fixed'));
  // Drawer-box wall stock is carried by runners and box joints; nails and locks belong to the 6 mm bottom.
  const drawerWalls = boards.length === 1 && boards[0] === 'drawer-box';
  const entries = hardwareFor(design, layout);
  const relevant = drawerWalls
    ? entries.filter(entry => entry.key !== NAIL_ENTRY.key && entry.key !== DRAWER_LOCK_ENTRY.key)
    : entries;
  return hardwareThicknessLimits(relevant, boards, fixedPanel ? fixedPanelThroughMm(design) : undefined);
}

export function rangeForParameter(
  parameter: RangeDefinition, design: ParameterDesign, hardwareFor: HardwareFor = pieceHardwareLimits,
): LimitedParameterRange {
  const { min, max } = parameter.platform;
  const rule = parameter.range?.(design, { min, max });
  const base = { min: Math.max(min, rule?.min ?? min), max: Math.min(max, rule?.max ?? max) };
  const limit = parameterHardwareLimits(parameter, design, hardwareFor);
  const low = fromMillimetres(limit.min, parameter.unit), high = fromMillimetres(limit.max, parameter.unit);
  const lower = low > base.min || low > high ? limit.lower : undefined;
  const upper = high < base.max || low > high ? limit.upper : undefined;
  return {
    min: Math.max(base.min, low), max: Math.min(base.max, high),
    ...(lower || upper ? { limitedBy: { ...(lower ? { min: lower.key } : {}), ...(upper ? { max: upper.key } : {}) } } : {}),
  };
}
