import { constructionOf } from '../../catalogue/domain/make/saved-construction';
import { defineParameter, nameInSentence, type ParameterAssignContext, type ParameterDesign, type ParameterRange } from './construction/parameter-registry';
import { type Construction, type SizeLimitsMm } from '../../design/domain/make/make-construction';
import { lowestHeightOf, SIZE_AXES, SIZE_KINDS, type SizeAxis, type SizeKind, type SizeKindKey, type SizeSide } from './size-kinds';
import { appliesToSizeKind } from './size-kind-parameters';
import { savedSizeLimitMm } from './size-limit-values';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * Each size kind's narrowest and widest width, height and depth as parameters (B15), generated from the size kinds
 * (furniture/size-kinds.ts): six for the wardrobe and for each kitchen cabinet unit, so a new cabinet unit brings its
 * own. Whole mm inside the kind's platform range; saved together under `construction.sizeLimitsMm` (with the kind they
 * were written for) and read through furniture/size-limit-values.ts, which narrows `furnitureModule(d).sizes(d)`. No
 * editor field: a business sets them and new pieces are stamped with them, each axis's minimum before its maximum so a
 * valid pair always stamps.
 */

const AXIS_KEY = { w: 'Width', h: 'Height', d: 'Depth' } as const;
const SIDE_KEY = { min: 'Min', max: 'Max' } as const;
const SIDE_LABEL = {
  w: { min: 'narrowest width', max: 'widest width' },
  h: { min: 'lowest height', max: 'tallest height' },
  d: { min: 'shallowest depth', max: 'deepest depth' },
} as const;
const other = (side: SizeSide): SizeSide => side === 'min' ? 'max' : 'min';

type SizeLimitKey<Kind extends SizeKindKey, Side extends SizeSide, Axis extends SizeAxis> =
  `${Kind}${typeof SIDE_KEY[Side]}${typeof AXIS_KEY[Axis]}`;
const keyOf = <Kind extends SizeKindKey, Side extends SizeSide, Axis extends SizeAxis>(kind: Kind, side: Side, axis: Axis) =>
  `${kind}${SIDE_KEY[side]}${AXIS_KEY[axis]}` as SizeLimitKey<Kind, Side, Axis>;

/** The piece's limit on one side in mm when it saves none: the platform's end (a wardrobe's or storage piece's lowest
 * height is the one its resize allows: 180 cm, or 60 once it is short or shaped, or a storage piece's own lower start). */
function fallbackMm(kind: SizeKind, axis: SizeAxis, side: SizeSide, design: ParameterDesign): number {
  if ((kind.key === 'wardrobe' || kind.preset) && axis === 'h' && side === 'min') return lowestHeightOf(kind, design) * 10;
  return kind.platform[axis][side === 'min' ? 0 : 1] * 10;
}
const limitMm = (studioCtx: StudioContext, kind: SizeKind, axis: SizeAxis, side: SizeSide, design: ParameterDesign) =>
  savedSizeLimitMm(studioCtx, design, axis, side) ?? fallbackMm(kind, axis, side, design);
/** The minimum may not rise above the piece's maximum, nor the maximum fall below its minimum. */
const pairRange = (kind: SizeKind, axis: SizeAxis, side: SizeSide) => (studioCtx: StudioContext, design: ParameterDesign, platform: ParameterRange): ParameterRange =>
  side === 'min' ? { min: platform.min, max: Math.min(platform.max, limitMm(studioCtx, kind, axis, 'max', design)) }
    : { min: Math.max(platform.min, limitMm(studioCtx, kind, axis, 'min', design)), max: platform.max };

function sizeLimitParameter<const Kind extends SizeKindKey, const Side extends SizeSide, const Axis extends SizeAxis>(
  kind: SizeKind<Kind>, side: Side, axis: Axis,
) {
  const key = keyOf(kind.key, side, axis);
  const [lo, hi] = kind.platform[axis];
  const platform = { min: lo * 10, max: hi * 10, step: 1 };
  const appliesTo = appliesToSizeKind(kind);
  const range = pairRange(kind, axis, side);
  const assign = (studioCtx: StudioContext, design: ParameterDesign, mm: number, context?: ParameterAssignContext): ParameterDesign | null => {
    if (!appliesTo(design, studioCtx)) return null;
    const allowed = range(studioCtx, design, platform);
    if (mm < allowed.min || mm > allowed.max) {
      context?.onReject?.('outside-range', `${key} ${mm} mm is outside ${allowed.min}–${allowed.max} mm`);
      return null;
    }
    const limits = { [side]: mm, [other(side)]: limitMm(studioCtx, kind, axis, other(side), design) } as { min: number; max: number };
    const size = Math.round(design[axis] * 10);
    if (size < limits.min || size > limits.max) {
      context?.onReject?.('does-not-fit', `${key} ${mm} mm leaves the piece's ${size} mm outside ${limits.min}–${limits.max} mm`);
      return null;
    }
    const now = constructionOf(design).sizeLimitsMm;
    const saved: SizeLimitsMm = now?.kind === kind.key ? now : { kind: kind.key };
    const sizeLimitsMm: SizeLimitsMm = { ...saved, [axis]: { ...saved[axis], [side]: mm } };
    const construction: Construction = constructionOf({ construction: { ...constructionOf(design), sizeLimitsMm } });
    return { ...structuredClone(design), construction };
  };
  return defineParameter({
    key, unit: 'mm', platform, levels: ['business', 'piece'], group: 'sizeLimits', field: false,
    label: `${kind.name}: ${SIDE_LABEL[axis][side]}`,
    help: `The ${SIDE_LABEL[axis][side]} this business allows for the ${nameInSentence(kind.name)}.`,
    ...(side === 'min' ? { atMost: keyOf(kind.key, 'max', axis) } : {}),
    saved: (design, studioCtx: StudioContext) => appliesTo(design, studioCtx) ? savedSizeLimitMm(studioCtx, design, axis, side) : undefined,
    fallback: (design) => fallbackMm(kind, axis, side, design),
    range: (design, allowed, studioCtx) => range(studioCtx, design, allowed),
    assign: (design, mm, studioCtx, context) => assign(studioCtx, design, mm, context),
    appliesTo,
  });
}

/** A size kind's six limit parameters: width, height, depth, each its minimum then its maximum. */
export const sizeLimitParameters = <const Kind extends SizeKindKey>(kind: SizeKind<Kind>) => [
  sizeLimitParameter(kind, 'min', 'w'), sizeLimitParameter(kind, 'max', 'w'),
  sizeLimitParameter(kind, 'min', 'h'), sizeLimitParameter(kind, 'max', 'h'),
  sizeLimitParameter(kind, 'min', 'd'), sizeLimitParameter(kind, 'max', 'd'),
] as const;
/** Every generated size limit parameter, in SIZE_KINDS order. */
export const SIZE_LIMIT_PARAMETERS = SIZE_KINDS.flatMap(kind => sizeLimitParameters(kind));
/** The keys of a kind's six limit parameters, by axis and side. */
export const sizeLimitKeys = <const Kind extends SizeKindKey>(kind: Kind) =>
  Object.fromEntries(SIZE_AXES.map(axis => [axis, { min: keyOf(kind, 'min', axis), max: keyOf(kind, 'max', axis) }])) as {
    readonly [Axis in SizeAxis]: { readonly min: SizeLimitKey<Kind, 'min', Axis>; readonly max: SizeLimitKey<Kind, 'max', Axis> }
  };
