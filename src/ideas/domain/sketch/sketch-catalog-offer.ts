import type { FurnitureOffer } from '../../../furniture/domain/furniture-offer';
import { furnitureKind } from '../../../design/domain/furniture/furniture-traits';
import type { SketchTemplate } from './sketch-catalog';
import { sketchToDesign } from '../../../furniture/domain/sketch/sketch-design';
import { piecePreset, type PiecePreset } from '../../../furniture/domain/piece-presets';
import { presetDesign } from '../../../furniture/domain/wardrobe/default-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** What Sketch's "Start from" asks of a business's offer. */
export type SketchOffer = Pick<FurnitureOffer, 'offersKind' | 'offersPreset' | 'offersFitting' | 'offersSketchTemplate' | 'storagePresets'>;

/** The offered preset a template is a piece of, the business's own included. */
const presetOf = (studioCtx: StudioContext, template: SketchTemplate, offer: SketchOffer): PiecePreset | undefined => template.preset === undefined
  ? undefined : offer.storagePresets.find(p => p.id === template.preset) ?? piecePreset(studioCtx, template.preset);

type Piece = { readonly kind: string; readonly fittings: readonly string[] };
/** The piece a template builds under an offer (its rails are the offered ones), once per offer and template: its kind of
 * furniture and the fittings it holds. */
const built = new WeakMap<SketchOffer, WeakMap<SketchTemplate, Piece>>();
function pieceOf(studioCtx: StudioContext, template: SketchTemplate, offer: SketchOffer): Piece {
  const pieces = built.get(offer) ?? new WeakMap<SketchTemplate, Piece>();
  built.set(offer, pieces);
  const kept = pieces.get(template);
  if (kept) return kept;
  // A storage template is a piece of its preset: its kind is the preset's, its fittings checked as the preset's (B75).
  const preset = presetOf(studioCtx, template, offer);
  // Only its kind and fittings are read: no decor is chosen for its glass (`[]`, no materials).
  const { design } = sketchToDesign(studioCtx, template.sketch, offer.offersFitting, preset && presetDesign(preset), []);
  const piece = { kind: furnitureKind(design), fittings: [...new Set(design.secs.slice(0, design.n).flat().map(item => item.k))] };
  pieces.set(template, piece);
  return piece;
}

/**
 * The ready-made sketches a business shows (B23), in the catalogue's order: each the business offers (`sketch-templates`),
 * whose piece is of a kind it offers, a storage template's preset offered (`offersPreset`), and every fitting of the
 * piece it builds offered. A business's own preset's template (B75) is offered when the preset is: the collection lists
 * the platform's templates only, and `offersSketchTemplate` narrows those. Sketching an existing piece is not creation
 * and does not ask this.
 */
export function offeredSketchTemplates(studioCtx: StudioContext, offer: SketchOffer, templates: readonly SketchTemplate[]): readonly SketchTemplate[] {
  return templates.filter(template => {
    const own = !!presetOf(studioCtx, template, offer)?.basedOn;
    if (!(own || offer.offersSketchTemplate(template.id)) || (template.preset && !offer.offersPreset(template.preset))) return false;
    const piece = pieceOf(studioCtx, template, offer);
    return offer.offersKind(piece.kind) && piece.fittings.every(kind => offer.offersFitting(kind));
  });
}
