import type { StudioContext } from '../studio-context';
import { FURNITURE_LEG_ENTRY } from './furniture-legs-hardware';
import { legFinish, type LegFinishKey } from '../../../design/domain/hardware/leg-finishes';
import { hardwareVariant, hardwareVariantName } from './piece-variants';

/** What a list calls a furniture leg: the product and, for a wooden one, its colour ("Tapered leg, oak"). Undefined for any
 * other hardware. */
export function legLineName(studioCtx: StudioContext, line: { readonly kind: string; readonly item?: string | undefined; readonly finish?: LegFinishKey | undefined }): string | undefined {
  const product = line.kind === FURNITURE_LEG_ENTRY.key && line.item !== undefined ? hardwareVariant(studioCtx, line.kind, line.item) : undefined;
  return product && hardwareVariantName(product) + (line.finish ? `, ${legFinish(line.finish).label.toLowerCase()}` : '');
}
