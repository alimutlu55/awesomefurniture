import type { BoardDecorSKU } from '../materials/decor-types';
import { withHandle } from '../materials/configured-materials';
import { presetDesign } from '../wardrobe/default-design';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { withFrontStyle } from '../wardrobe/front-styles';
import type { PiecePreset } from './piece-presets';
import { buildPreset } from './preset-builder';

import type { StudioContext } from '../catalog/studio-context';
/** A storage preset as a new piece of it opens: built by the one preset builder (preset-builder.ts), then what it takes of
 * its own. Apart from the builder, which the kitchen's designs read too, so what a storage piece asks of the whole engine
 * stays out of their way. */

/** A new piece of a storage preset as it opens, at `size` (the size it starts at; default its own), with every fitting
 * its layout names: what its card is drawn from. Its layout's problems are left out: a card shows the preset's intent. */
export function presetPiece(studioCtx: StudioContext, preset: PiecePreset, size: { readonly w: number; readonly h: number; readonly d?: number } = preset.size): EditorDesign {
  return buildPreset(studioCtx, preset, { ...presetDesign(preset), w: size.w, h: size.h, ...(size.d === undefined ? {} : { d: size.d }) }).design;
}

/**
 * A new piece of `preset`, already stamped, with what the preset opens with: its layout at the piece's own size, then
 * its front style and handle, written as the stamp and the handle command write them. A preset with none of them gives
 * the piece back as it is. A layout the profile's checks let through always applies: one that does not throws, never
 * opening the piece empty without saying why.
 */
export function withPresetLayout(studioCtx: StudioContext, design: EditorDesign, preset: PiecePreset, offersFitting: OffersFitting, materials: readonly BoardDecorSKU[]): EditorDesign {
  // The one preset builder (preset-builder.ts): its layout, the way it stands and its drawer fronts.
  const built = buildPreset(studioCtx, preset, design, { offersFitting, materials });
  let next = built.design;
  if (built.problems.length) {
    // A platform preset whose layout holds a fitting the business does not offer opens as its empty carcass, as it did
    // before it came built; a business's own layout is checked with its profile (catalog-checks.ts), so it always applies.
    if (!preset.basedOn) next = buildPreset(studioCtx, (({ layout: _laid, ...empty }) => empty)(preset), design, { offersFitting, materials }).design;
    else throw new Error(`${preset.name}'s layout does not fit a new one: ${built.problems.map(p => `${p.path}: ${p.message}`).join('; ')}`);
  }
  if (preset.frontStyle !== undefined) next = withFrontStyle(studioCtx, next, preset.frontStyle);
  if (preset.handle !== undefined) {
    const handled = withHandle(studioCtx, next, preset.handle);
    if (!handled) throw new Error(`${preset.name}'s handle "${preset.handle}" is not a known handle`);
    next = handled;
  }
  return next;
}
