import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { offeredLegs, onFurnitureLegs } from '../../domain/stand-choice';
import { FURNITURE_LEG_ENTRY, legForm, legSpec } from '../../../catalogue/domain/hardware/furniture-legs-hardware';
import { DEFAULT_LEG_FINISH, LEG_FINISHES, type LegFinish, type LegFinishKey } from '../../../design/domain/hardware/leg-finishes';
import type { LegFormKey } from '../../../catalogue/domain/hardware/leg-shapes';
import { hardwareVariantName, pieceVariant } from '../../../catalogue/domain/hardware/piece-variants';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { legHeights, withLegs } from '../../domain/wardrobe/legs-change';
import { plinthOf } from '../../domain/wardrobe/plinth-values';

/** What Size and an agent's spec offer of the legs a piece stands on; nothing in a row that does not apply. */
export interface LegOffer {
  readonly styles: readonly { readonly key: string; readonly label: string; readonly form: LegFormKey; readonly chosen: boolean }[];
  /** `blocked`: why the piece cannot stand that high as it is. */
  readonly heights: readonly { readonly mm: number; readonly chosen: boolean; readonly blocked?: string | undefined }[];
  readonly finishes: readonly (LegFinish & { readonly key: LegFinishKey; readonly chosen: boolean })[];
}
const NONE: LegOffer = Object.freeze({ styles: [], heights: [], finishes: [] });

/** The legs the studio offers, as a piece standing on some may have them. */
export function createLegOffer({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createLegOffer');
  function legOffer(design: EditorDesign): LegOffer {
    if (!onFurnitureLegs(design)) return NONE;
    const now = pieceVariant(studioCtx, design, FURNITURE_LEG_ENTRY), offered = offeredLegs(studioCtx), mm = Math.round(plinthOf(design) * 10);
    const styles = offered.some(leg => leg.key === now.key) ? offered : [...offered, now], heights = [...new Set([...legHeights(studioCtx, design, now), mm])].sort((a, b) => a - b);
    const finish = design.construction?.legFinish ?? DEFAULT_LEG_FINISH;
    return {
      styles: styles.map(leg => ({ key: leg.key, label: leg.short ?? hardwareVariantName(leg), form: legSpec(leg).form, chosen: leg.key === now.key })),
      heights: heights.map(height => {
        const set = height === mm ? undefined : withLegs(studioCtx, design, { heightMm: height });
        return { mm: height, chosen: height === mm, ...(set && 'refusal' in set ? { blocked: set.refusal } : {}) };
      }),
      finishes: legForm(now).material === 'wood' ? LEG_FINISHES.map(entry => ({ ...entry, chosen: entry.key === finish })) : [],
    };
  }
  return { legOffer };
}
