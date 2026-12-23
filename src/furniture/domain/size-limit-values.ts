import { validSizeLimitsMm, type Construction } from '../../design/domain/make/make-construction';
import { SIZE_AXES, sizeKindOf, type SizeAxis, type SizeKindDesign, type SizeSide } from './size-kinds';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * A piece's saved size limits (B15): the narrowest and widest width, height and depth a workshop allows for its size
 * kind, saved as one `sizeLimitsMm` record on its `Construction` and read here. `narrowSizes` is the one reader: the
 * furniture modules' `sizes`, the design spec and Sketch narrow their own ranges with it. A limit only narrows.
 * Kept free of the parameter registry and the catalog: the furniture modules read it, and the registry reaches them.
 */

/** The narrowest design these readers depend on. */
export interface SizeLimitDesign extends SizeKindDesign {
  readonly construction?: Partial<Construction> | undefined;
}

/** The piece's saved limit in mm, if its record is for its own kind and the value lies inside the kind's platform. */
export function savedSizeLimitMm(studioCtx: StudioContext, design: SizeLimitDesign, axis: SizeAxis, side: SizeSide): number | undefined {
  const kind = sizeKindOf(studioCtx, design);
  const record = kind && validSizeLimitsMm(design.construction?.sizeLimitsMm);
  if (!kind || !record || record.kind !== kind.key) return undefined;
  const mm = record[axis]?.[side];
  const [lo, hi] = kind.platform[axis];
  return mm !== undefined && mm >= lo * 10 && mm <= hi * 10 ? mm : undefined;
}

/** `range` narrowed by the piece's saved limits, axis by axis (cm). Never wider than `range`; an axis whose narrowed min
 * would pass its max keeps `range`'s own. */
export function narrowSizes<R extends { readonly [A in SizeAxis]: readonly [number, number] }>(studioCtx: StudioContext, design: SizeLimitDesign, range: R): R {
  const axes = SIZE_AXES.map(axis => {
    const [lo, hi] = range[axis];
    const min = savedSizeLimitMm(studioCtx, design, axis, 'min'), max = savedSizeLimitMm(studioCtx, design, axis, 'max');
    if (min === undefined && max === undefined) return [axis, range[axis]] as const;
    const low = Math.max(lo, min === undefined ? lo : min / 10), high = Math.min(hi, max === undefined ? hi : max / 10);
    return [axis, low <= high ? [low, high] as const : range[axis]] as const;
  });
  return { ...range, ...Object.fromEntries(axes) };
}
