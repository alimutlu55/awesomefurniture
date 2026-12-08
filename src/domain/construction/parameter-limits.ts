import { installationKind } from '../kitchen/kitchen-units';
import { fitting } from '../wardrobe/fittings';
import { pieceHardware, hasGlassFronts } from '../hardware/piece-hardware';
import type { HardwareEntry, MountTarget } from '../hardware/hardware-types';
import { fromMillimetres, type ParameterDefinition, type ParameterDesign, type ParameterRange } from './parameter-registry';

type HardwareFor = (design: ParameterDesign) => readonly HardwareEntry[];
type RangeDefinition = Pick<ParameterDefinition, 'boards' | 'platform' | 'range' | 'unit'>;

export interface LimitedParameterRange extends ParameterRange {
  readonly limitedBy?: { readonly min?: string; readonly max?: string };
}

/** The entries with the tightest bounds, in piece order when entries tie. */
export function hardwareThicknessLimits(entries: readonly HardwareEntry[], boards: readonly MountTarget[]) {
  let min = -Infinity, max = Infinity;
  let lower: HardwareEntry | undefined, upper: HardwareEntry | undefined;
  for (const entry of entries) {
    if (!entry.mountsOn.some(role => boards.includes(role))) continue;
    const thickness = entry.rules.boardThicknessMm;
    if (thickness.min !== undefined && thickness.min > min) { min = thickness.min; lower = entry; }
    if (thickness.max !== undefined && thickness.max < max) { max = thickness.max; upper = entry; }
  }
  return { min, max, lower, upper };
}

export function rangeForParameter(
  parameter: RangeDefinition, design: ParameterDesign, hardwareFor: HardwareFor = pieceHardware,
): LimitedParameterRange {
  const { min, max } = parameter.platform;
  const rule = parameter.range?.(design, { min, max });
  const base = { min: Math.max(min, rule?.min ?? min), max: Math.min(max, rule?.max ?? max) };
  const roles = parameter.boards;
  if (!roles?.length) return base;
  // Kitchen front stock is selected by one decor. Glass uses its own fittings.
  const noFrontStock = design.product === 'kitchen' && roles.some(role => role === 'front' || role === 'door')
    && (hasGlassFronts(design) || (!installationKind(design) && !design.secs.some(section => section.some(item => {
      const definition = fitting(item.k);
      return definition?.opens && !definition.ownFront;
    }))));
  const boards = noFrontStock ? roles.filter(role => role !== 'front' && role !== 'door') : roles;
  if (!boards.length) return base;
  const limit = hardwareThicknessLimits(hardwareFor(design), boards);
  const low = fromMillimetres(limit.min, parameter.unit), high = fromMillimetres(limit.max, parameter.unit);
  const lower = low > base.min || low > high ? limit.lower : undefined;
  const upper = high < base.max || low > high ? limit.upper : undefined;
  return {
    min: Math.max(base.min, low), max: Math.min(base.max, high),
    ...(lower || upper ? { limitedBy: { ...(lower ? { min: lower.key } : {}), ...(upper ? { max: upper.key } : {}) } } : {}),
  };
}
