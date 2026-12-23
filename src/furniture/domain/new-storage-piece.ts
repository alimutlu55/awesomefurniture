import { sketchInterior } from './sketch/sketch-layout';
import { hangingHeight } from './catalog/starting-values';
import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import { withStrongTop } from './strength/thicker-top';
import { withHandle } from '../../catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';
import { isSplit, mm, SKETCH_BOARD, type SketchNode, type SketchSplit } from '../../design/domain/sketch/sketch';
import { FILL_KIND } from './sketch/sketch-rules';
import { wardrobePanelThickness, wardrobeShelfThickness } from './wardrobe/carcass';
import { presetDesign } from './wardrobe/default-design';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { OffersFitting } from './wardrobe/fitting-offer';
import { fittingHeightsOf } from './wardrobe/fitting-size-values';
import { withFrontStyle } from './wardrobe/front-styles';
import { plinthOf } from './wardrobe/plinth-values';
import type { Purpose } from '../../design/domain/wardrobe/purposes';
import { underCarcassTop } from './wardrobe/top-change';
import { emptyCarcass, type PiecePreset } from './piece-presets';
import { hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { buildPreset, presetLayoutAt, type PresetTakes } from './preset-builder';
import { rowAcross, strongPiece } from './preset-strength';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** A storage preset as a new piece of it opens: built by the one preset builder (preset-builder.ts), then what it takes of
 * its own. Apart from the builder, which the kitchen's designs read too, so what a storage piece asks of the whole engine
 * stays out of their way. */

/** A new piece of `preset` on `base`, laid out across its width with the uprights or thicker shelves what it keeps needs
 * there (preset-strength.ts), and the layout it was built with (none on an empty carcass). One whose top starts thicker than
 * its sides is laid out under a plain one, in the layout's own proportions, and then takes its top as a piece does whose
 * top is changed; one the top does not go on keeps the plain one. Last, a top too thin for what stands or sits on it is made
 * as thick as that needs (engine/physics/thicker-top.ts): a bench's seat. An empty carcass keeps its own, to be filled first. */
export function buildStoragePiece(studioCtx: StudioContext, preset: PiecePreset, base: EditorDesign, takes: PresetTakes): { design: EditorDesign; problems: FieldProblem[]; layout?: SketchNode } {
  const plain = underCarcassTop(studioCtx, base), built = underPlainTop(studioCtx, preset, plain.design, takes), topped = plain.back(built.design);
  const design = 'design' in topped ? topped.design : built.design;
  return { ...built, design: preset.layout && !built.problems.length ? withStrongTop(studioCtx, design, newHeight(studioCtx, design)) : design };
}
/** How high a new piece's underside is over the floor (cm): where its kind hangs, else on the floor. */
const newHeight = (studioCtx: StudioContext, design: EditorDesign) => hangsOnWall(design) ? hangingHeight(studioCtx, design, studioCtx.stamp.parameters) ?? 0 : 0;

/** The same under a top as thick as its sides. */
function underPlainTop(studioCtx: StudioContext, preset: PiecePreset, base: EditorDesign, takes: PresetTakes): ReturnType<typeof buildStoragePiece> {
  if (preset.row && preset.layout && !preset.basedOn) {
    // One door to a bay, a pair to each where one leaf would be too wide (the builder says so).
    const across = (doors: 'one' | 'pair') => { const layout = rowAcross(studioCtx, preset.layout!, base, doors); return layout && laidOut(studioCtx, preset, layout, base, takes); };
    const one = across('one');
    return one?.problems.length ? across('pair')! : one ?? { design: base, problems: [{ path: 'layout', message: `Too narrow for ${preset.name.toLowerCase()}` }] };
  }
  const layout = presetLayoutAt(preset, base);
  return layout ? laidOut(studioCtx, preset, layout, base, takes) : buildPreset(studioCtx, preset, base, takes);
}

/** A layout whose fittings that reach the board over them as the preset is drawn reach it on `base` too, where that stands a
 * little higher or lower: a business's own boards, legs for a plinth, another height. The highest in a space takes the
 * difference, within the heights set for it; stopping short, it would bring a shelf of its own right under that board. */
function reachingUp(studioCtx: StudioContext, preset: PiecePreset, layout: SketchNode, base: EditorDesign): SketchNode {
  const stands = preset.stands?.[0], plinth = (design: Pick<EditorDesign, 'stands' | 'plinthHeight'>) => plinthOf(stands ? { ...design, stands } : design);
  /** How high a space is clear, and the shelf board that parts it, as the preset is drawn and on this piece. */
  interface Room { readonly clear: number; readonly shelf: number }
  const half = (node: SketchSplit, { shelf }: Room) => (node.thicknessMm === undefined ? shelf : node.thicknessMm / 10) / 2;
  const under = (node: SketchSplit, room: Room): Room => ({ ...room, clear: node.at - half(node, room) }), over = (node: SketchSplit, room: Room): Room => ({ ...room, clear: room.clear - node.at - half(node, room) });
  const up = (node: SketchNode, drawn: Room, here: Room): SketchNode => {
    if (isSplit(node)) return node.axis === 'v' ? { ...node, a: up(node.a, drawn, here), b: up(node.b, drawn, here) }
      : { ...node, a: up(node.a, under(node, drawn), under(node, here)), b: up(node.b, over(node, drawn), over(node, here)) };
    const more = here.clear - drawn.clear;
    if (!node.items || Math.abs(more) < .05) return node;
    return { ...node, items: node.items.map(it => {
      const h = mm(it.h + more), { min, max } = fittingHeightsOf(base, it.k), reaches = Math.abs(it.y + it.h - drawn.clear) < .05;
      return reaches && h >= min && h <= max ? { ...it, h } : it;
    }) };
  };
  return up(layout, { clear: sketchInterior(preset.size, SKETCH_BOARD, plinth({})).H, shelf: SKETCH_BOARD },
    { clear: sketchInterior(base, wardrobePanelThickness(studioCtx, base), plinth(base)).H, shelf: wardrobeShelfThickness(studioCtx, base) });
}

/** `layout`, laid out for the piece's width already, built as strong as what it keeps needs. */
function laidOut(studioCtx: StudioContext, preset: PiecePreset, across: SketchNode, base: EditorDesign, takes: PresetTakes) {
  const layout = preset.basedOn ? across : reachingUp(studioCtx, preset, across, base);
  return strongPiece(studioCtx, { layout, base }, takes.materials, laid => buildPreset(studioCtx, { ...preset, layout: laid.layout, size: { ...preset.size, w: laid.base.w } }, laid.base, takes),
    design => newHeight(studioCtx, design), !!preset.row && !preset.basedOn);
}

/** A new piece of a storage preset as it opens, at `size` (the size it starts at; default its own), with every fitting
 * its layout names: what its card is drawn from. Its layout's problems are left out: a card shows the preset's intent. */
export function presetPiece(studioCtx: StudioContext, preset: PiecePreset, size: { readonly w: number; readonly h: number; readonly d?: number } = preset.size): EditorDesign {
  const takes: PresetTakes = { offersFitting: () => true, materials: studioCtx.offered('materials').map(entry => entry.item) };
  return buildStoragePiece(studioCtx, preset, { ...presetDesign(preset), w: size.w, h: size.h, ...(size.d === undefined ? {} : { d: size.d }) }, takes).design;
}

/** What a new storage piece is asked for that its preset does not start with: its width and depth (cm), and what its shelves
 * are for. */
export interface PresetAsk { readonly w?: number | undefined; readonly d?: number | undefined; readonly keeps?: Purpose | undefined }

/** A layout whose shelves are for `keeps`. */
const keeping = (node: SketchNode, keeps: Purpose): SketchNode => isSplit(node) ? { ...node, a: keeping(node.a, keeps), b: keeping(node.b, keeps) }
  : node.fill === 'shelves' ? { ...node, purpose: keeps }
  : node.items ? { ...node, items: node.items.map(it => it.k === FILL_KIND.shelves ? { ...it, purpose: keeps } : it) } : node;

/**
 * A new piece of `preset`, already stamped, with what the preset opens with: its layout at the piece's own size, then
 * its front style and handle, written as the stamp and the handle command write them. A preset with none of them gives
 * the piece back as it is. A layout the profile's checks let through always applies: one that does not throws, never
 * opening the piece empty without saying why. `asked`: laid out for the width and the use it is asked for; one too narrow
 * for the layout is given it as it is drawn, at the width it starts at (a row of alike bays has none narrower: it is empty).
 * It opens as deep as it starts, under a top strong enough for the depth it is asked for: a narrower board bends more.
 */
export function withPresetLayout(
  studioCtx: StudioContext, design: EditorDesign, preset: PiecePreset, offersFitting: OffersFitting, materials: readonly BoardDecorSKU[], { w = design.w, d = design.d, keeps }: PresetAsk = {},
): EditorDesign {
  const own = preset.layout && keeps ? { ...preset, layout: keeping(preset.layout, keeps) } : preset, piece = { ...design, w }, takes: PresetTakes = { offersFitting, materials };
  let built: ReturnType<typeof buildPreset> = buildStoragePiece(studioCtx, own, piece, takes);
  if (built.problems.length && w !== design.w && !own.row) built = buildPreset(studioCtx, own, design, takes);
  let next: EditorDesign = w === design.w ? built.design : { ...built.design, w };
  if (built.problems.length) {
    // A platform preset whose layout holds a fitting the business does not offer opens as its empty carcass, as it did
    // before it came built; a business's own layout is checked with its profile (catalog-checks.ts), so it always applies.
    if (!preset.basedOn) next = buildPreset(studioCtx, emptyCarcass(preset), piece, takes).design;
    else throw new Error(`${preset.name}'s layout does not fit a new one: ${built.problems.map(p => `${p.path}: ${p.message}`).join('; ')}`);
  }
  if (d < design.d && preset.layout && !built.problems.length) next = { ...withStrongTop(studioCtx, { ...next, d }, newHeight(studioCtx, next)), d: next.d };
  if (preset.frontStyle !== undefined) next = withFrontStyle(studioCtx, next, preset.frontStyle);
  if (preset.handle !== undefined) {
    const handled = withHandle(studioCtx, next, preset.handle);
    if (!handled) throw new Error(`${preset.name}'s handle "${preset.handle}" is not a known handle`);
    next = handled;
  }
  return next;
}
