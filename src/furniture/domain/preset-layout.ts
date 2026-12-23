import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import { isSplit, SKETCH_VERSION, type Sketch, type SketchNode, type SketchPath } from '../../design/domain/sketch/sketch';
import { sketchToDesign } from './sketch/sketch-design';
import { FILL_KIND, sketchProblems } from './sketch/sketch-rules';
import { presetDesign } from './wardrobe/default-design';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { OffersFitting } from './wardrobe/fitting-offer';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { PIECE_PRESETS, type PiecePreset } from './piece-presets';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * A business's own storage preset's layout (B74): the boards, fills and fronts a new piece of it opens with, in the
 * design spec's `layout` form. One rule builds it and says where it is wrong, for the profile's checks (the preset's own
 * check, and the catalog's for what the business offers) and for the piece made from it (createEditorState), so a
 * layout the checks let through always applies. Applied once, when a piece is created (D3).
 */

/** Where a layout is wrong: the place a sketch rule names (`layout.a.b`; the frame at `layout`). */
const layoutPath = (path: SketchPath | 'frame') => path === 'frame' ? 'layout' : ['layout', ...path].join('.');

/** What a layout reads of its preset: its name, the fittings it takes and the platform preset it is based on. */
export type LayoutPreset = Pick<PiecePreset, 'name' | 'fittings' | 'basedOn'>;

const baseName = (preset: LayoutPreset) => (PIECE_PRESETS.find(p => p.id === preset.basedOn)?.name ?? preset.name).toLowerCase();

/** A preset's layout as a sketch of a piece of outer size `size` (cm): the one way a layout is drawn out. */
export const presetLayoutSketch = (layout: SketchNode, size: { readonly w: number; readonly h: number; readonly d: number }): Sketch =>
  ({ version: SKETCH_VERSION, w: size.w, h: size.h, d: size.d, root: layout });

/** The layout built on `base` (a new piece of the preset, at its size), with what is wrong with it: each problem at
 * the space it is in. A fitting is taken when the preset takes it and `offersFitting` (the business's offer) offers it. */
export function presetLayoutDesign(
  studioCtx: StudioContext, preset: LayoutPreset, layout: SketchNode, base: EditorDesign, offersFitting: OffersFitting, materials: readonly BoardDecorSKU[],
): { design: EditorDesign; problems: FieldProblem[] } {
  const takes = (kind: string) => preset.fittings.some(k => k === kind) && offersFitting(kind);
  const refusal = (kind: string) => preset.fittings.some(k => k === kind)
    ? `${fitting(kind)?.name ?? kind} is not offered here` : `${fitting(kind)?.name ?? kind} is not a fitting a ${baseName(preset)} takes`;
  const sketch = presetLayoutSketch(layout, base);
  const { design, leaves } = sketchToDesign(studioCtx, sketch, takes, base, materials);
  const untakenFills = fillsNotTaken(layout, '', takes, refusal);
  if (untakenFills.length) return { design, problems: untakenFills };
  const wrong = sketchProblems(studioCtx, sketch, design, takes, leaves).map(p => ({ path: layoutPath(p.path), message: p.message }));
  if (wrong.length) return { design, problems: wrong };
  const untaken = [...new Set(design.secs.slice(0, design.n).flat().map(item => item.k).filter(k => k !== 'void' && !takes(k)))];
  return { design, problems: untaken.map(k => ({ path: 'layout', message: refusal(k) })) };
}

/** What is wrong with an own preset's layout on `base`, a new piece of it: by default its base preset's design at the own
 * starting size (what the preset alone shows); the catalog checks give the piece as the business stamps it. None without
 * a layout. */
export function presetLayoutProblems(
  studioCtx: StudioContext, preset: PiecePreset, offersFitting: OffersFitting, materials: readonly BoardDecorSKU[], base: EditorDesign = presetDesign(preset),
): FieldProblem[] {
  return preset.layout ? presetLayoutDesign(studioCtx, preset, preset.layout, base, offersFitting, materials).problems : [];
}

/** The spaces whose shelves or drawers are not taken, each at its place (a rail is `sketchProblems`'s own: it is measured
 * against the rails taken). */
function fillsNotTaken(node: SketchNode, path: SketchPath, takes: OffersFitting, refusal: (kind: string) => string): FieldProblem[] {
  if (isSplit(node)) return [...fillsNotTaken(node.a, path + 'a', takes, refusal), ...fillsNotTaken(node.b, path + 'b', takes, refusal)];
  const kind = node.fill === 'shelves' || node.fill === 'drawers' ? FILL_KIND[node.fill] : undefined;
  return kind && !takes(kind) ? [{ path: layoutPath(path), message: refusal(kind) }] : [];
}
