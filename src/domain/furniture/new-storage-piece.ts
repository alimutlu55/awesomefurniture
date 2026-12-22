import type { FieldProblem } from '../construction/field-descriptors';
import { withHandle } from '../materials/configured-materials';
import type { BoardDecorSKU } from '../materials/decor-types';
import { isSplit, type SketchNode } from '../sketch/sketch';
import { presetDesign } from '../wardrobe/default-design';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { withFrontStyle } from '../wardrobe/front-styles';
import type { Purpose } from '../wardrobe/purposes';
import { emptyCarcass, type PiecePreset } from './piece-presets';
import { buildPreset, presetLayoutAt, type PresetTakes } from './preset-builder';
import { strongPiece } from './preset-strength';

import type { StudioContext } from '../catalog/studio-context';
/** A storage preset as a new piece of it opens: built by the one preset builder (preset-builder.ts), then what it takes of
 * its own. Apart from the builder, which the kitchen's designs read too, so what a storage piece asks of the whole engine
 * stays out of their way. */

/** A new piece of `preset` on `base`, laid out across its width with the uprights or thicker shelves what it keeps needs
 * there (preset-strength.ts), and the layout it was built with (none on an empty carcass). */
export function buildStoragePiece(studioCtx: StudioContext, preset: PiecePreset, base: EditorDesign, takes: PresetTakes): { design: EditorDesign; problems: FieldProblem[]; layout?: SketchNode } {
  const layout = presetLayoutAt(preset, base);
  if (!layout) return buildPreset(studioCtx, preset, base, takes);
  // Laid out for the width already, so the builder takes it as it is.
  return strongPiece(studioCtx, { layout, base }, takes.materials, laid => buildPreset(studioCtx, { ...preset, layout: laid.layout, size: { ...preset.size, w: laid.base.w } }, laid.base, takes));
}

/** A new piece of a storage preset as it opens, at `size` (the size it starts at; default its own), with every fitting
 * its layout names: what its card is drawn from. Its layout's problems are left out: a card shows the preset's intent. */
export function presetPiece(studioCtx: StudioContext, preset: PiecePreset, size: { readonly w: number; readonly h: number; readonly d?: number } = preset.size): EditorDesign {
  const takes: PresetTakes = { offersFitting: () => true, materials: studioCtx.offered('materials').map(entry => entry.item) };
  return buildStoragePiece(studioCtx, preset, { ...presetDesign(preset), w: size.w, h: size.h, ...(size.d === undefined ? {} : { d: size.d }) }, takes).design;
}

/** What a new storage piece is asked for that its preset does not start with: its width (cm), what its shelves are for, and
 * how tall the person it is for is (cm; the height it starts at follows, catalog/suited-height.ts). */
export interface PresetAsk { readonly w?: number | undefined; readonly keeps?: Purpose | undefined; readonly person?: number | undefined }

/** A layout whose shelves are for `keeps`. */
const keeping = (node: SketchNode, keeps: Purpose): SketchNode => isSplit(node) ? { ...node, a: keeping(node.a, keeps), b: keeping(node.b, keeps) }
  : node.fill === 'shelves' ? { ...node, purpose: keeps } : node;

/**
 * A new piece of `preset`, already stamped, with what the preset opens with: its layout at the piece's own size, then
 * its front style and handle, written as the stamp and the handle command write them. A preset with none of them gives
 * the piece back as it is. A layout the profile's checks let through always applies: one that does not throws, never
 * opening the piece empty without saying why. `asked`: laid out for the width and the use it is asked for; one too narrow
 * for the layout is given it as it is drawn, at the width it starts at.
 */
export function withPresetLayout(
  studioCtx: StudioContext, design: EditorDesign, preset: PiecePreset, offersFitting: OffersFitting, materials: readonly BoardDecorSKU[], { w = design.w, keeps }: PresetAsk = {},
): EditorDesign {
  const own = preset.layout && keeps ? { ...preset, layout: keeping(preset.layout, keeps) } : preset, piece = { ...design, w }, takes: PresetTakes = { offersFitting, materials };
  let built: ReturnType<typeof buildPreset> = buildStoragePiece(studioCtx, own, piece, takes);
  if (built.problems.length && w !== design.w) built = buildPreset(studioCtx, own, design, takes);
  let next: EditorDesign = w === design.w ? built.design : { ...built.design, w };
  if (built.problems.length) {
    // A platform preset whose layout holds a fitting the business does not offer opens as its empty carcass, as it did
    // before it came built; a business's own layout is checked with its profile (catalog-checks.ts), so it always applies.
    if (!preset.basedOn) next = buildPreset(studioCtx, emptyCarcass(preset), piece, takes).design;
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
