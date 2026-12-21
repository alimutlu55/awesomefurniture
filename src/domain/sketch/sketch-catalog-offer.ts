import type { FurnitureOffer } from '../furniture/furniture-offer';
import { furnitureKind } from '../furniture/furniture';
import type { SketchTemplate } from './sketch-catalog';
import { sketchToDesign } from './sketch-design';
import { piecePreset, type PiecePreset } from '../furniture/piece-presets';
import { presetDesign } from '../wardrobe/default-design';

import type { KnownItems } from '../catalog/known-items';
/** What Sketch's "Start from" asks of a business's offer. */
export type SketchOffer = Pick<FurnitureOffer, 'offersKind' | 'offersPreset' | 'offersFitting' | 'offersSketchTemplate' | 'storagePresets'>;

/** The offered preset a template is a piece of, the business's own included. */
const presetOf = (template: SketchTemplate, offer: SketchOffer, known: KnownItems): PiecePreset | undefined => template.preset === undefined
  ? undefined : offer.storagePresets.find(p => p.id === template.preset) ?? piecePreset(template.preset, known);

type Piece = { readonly kind: string; readonly fittings: readonly string[] };
/** The piece a template builds under an offer (its rails are the offered ones), once per offer and template: its kind of
 * furniture and the fittings it holds. */
const built = new WeakMap<SketchOffer, WeakMap<SketchTemplate, Piece>>();
function pieceOf(template: SketchTemplate, offer: SketchOffer, known: KnownItems): Piece {
  const pieces = built.get(offer) ?? new WeakMap<SketchTemplate, Piece>();
  built.set(offer, pieces);
  const kept = pieces.get(template);
  if (kept) return kept;
  // A storage template is a piece of its preset: its kind is the preset's, its fittings checked as the preset's (B75).
  const preset = presetOf(template, offer, known);
  // Only its kind and fittings are read: no decor is chosen for its glass (`[]`, no materials).
  const { design } = sketchToDesign(template.sketch, offer.offersFitting, preset && presetDesign(preset), [], known);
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
export function offeredSketchTemplates(offer: SketchOffer, templates: readonly SketchTemplate[], known: KnownItems): readonly SketchTemplate[] {
  return templates.filter(template => {
    const own = !!presetOf(template, offer, known)?.basedOn;
    if (!(own || offer.offersSketchTemplate(template.id)) || (template.preset && !offer.offersPreset(template.preset))) return false;
    const piece = pieceOf(template, offer, known);
    return offer.offersKind(piece.kind) && piece.fittings.every(kind => offer.offersFitting(kind));
  });
}
