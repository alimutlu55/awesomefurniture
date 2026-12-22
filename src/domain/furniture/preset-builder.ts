import type { FieldProblem } from '../construction/field-descriptors';
import type { BoardDecorSKU } from '../materials/decor-types';
import { isSplit, SKETCH_BOARD, sketchInterior, type SketchNode } from '../sketch/sketch';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { kitchenInside, registryHeights, shareHeight } from '../kitchen/kitchen-fill';
import type { KitchenUnitKey } from '../kitchen/kitchen-units';
import type { CabinetPresetForm } from './cabinet-preset';
import { kindStand } from './piece-stand';
import { presetLayoutDesign, type LayoutPreset } from './preset-layout';
import type { PiecePreset } from './piece-presets';
import { presetDesign } from '../wardrobe/default-design';
import { frontStacks, proportionFronts } from '../wardrobe/drawer-stacks';

import type { StudioContext } from '../catalog/studio-context';
/** What a piece built from a preset may hold: the fittings the business offers, the materials a glass front takes. */
export interface PresetTakes {
  readonly offersFitting: OffersFitting;
  readonly materials: readonly BoardDecorSKU[];
}
const EVERYTHING: PresetTakes = { offersFitting: () => true, materials: [] };

/** A whole millimetre, in centimetres. */
const mm = (cm: number) => Math.round(cm * 10) / 10;

/** How many uprights stand across a node's width: on any one level, the most. */
const uprights = (node: SketchNode): number => !isSplit(node) ? 0
  : node.axis === 'v' ? uprights(node.a) + 1 + uprights(node.b) : Math.max(uprights(node.a), uprights(node.b));

/** A platform preset's layout at the piece's width: the clear space between its uprights grown or shrunk alike, each
 * upright the same board, so a business that starts the piece wider or narrower (B53) gets the same bays in proportion.
 * A business's own preset (B74, `basedOn` a platform one) is drawn at the size the business gave it: its layout as written. */
export function presetLayoutAt(form: CabinetPresetForm & Partial<LayoutPreset>, size: { readonly w: number; readonly h: number }): SketchNode | undefined {
  const layout = form.layout, own = form.size?.w;
  if (!layout || form.basedOn || own === undefined || Math.abs(own - size.w) < 1e-9) return layout;
  const n = uprights(layout), T = SKETCH_BOARD, scale = (sketchInterior(size).W - n * T) / (sketchInterior({ w: own, h: size.h }).W - n * T);
  // `from` is where the node's space starts, `to` where it starts now.
  const place = (node: SketchNode, from: number, to: number): SketchNode => {
    if (!isSplit(node)) return node;
    if (node.axis === 'h') return { ...node, a: place(node.a, from, to), b: place(node.b, from, to) };
    const left = uprights(node.a), at = mm(to + (node.at - from - left * T - T / 2) * scale + left * T + T / 2);
    return { ...node, at, a: place(node.a, from, to), b: place(node.b, node.at + T / 2, at + T / 2) };
  };
  return place(layout, 0, 0);
}

/**
 * The one preset builder (C5): a new piece of `form` on `base`, a new piece of its kind at the size it starts at. A
 * kitchen unit's `parts` fill its one opening (kitchen-fill.ts), with no door on it; a storage
 * piece's `layout` lays out its bays, boards, fills and fronts (preset-layout.ts), each fitting one the preset takes and
 * `takes` offers. What is wrong with the layout on `base` is returned with it, at the space it is in.
 */
export function buildPreset(studioCtx: StudioContext, form: CabinetPresetForm & Partial<LayoutPreset>, base: EditorDesign, takes: PresetTakes = EVERYTHING): { design: EditorDesign; problems: FieldProblem[] } {
  let design = base, problems: FieldProblem[] = [];
  // It stands as it will first (a desk on the floor, wall shelves on the wall) before anything is laid out in it, so its
  // layout fills the inside it will have.
  const stand = form.stands?.[0];
  if (stand && stand !== kindStand(design)) design = { ...design, stands: stand };
  // And shows its drawers' fronts as it will, so its layout sets them out (sketch-design.ts).
  if (form.drawerFronts) design = { ...design, drawerFronts: form.drawerFronts };
  if (form.parts) {
    const inside = kitchenInside(design.h, (design.unit ?? 'base') as KitchenUnitKey);
    // A new unit starts open, as every piece does: doors are put on with Fronts, never on their own.
    design = { ...design, secs: [shareHeight(form.parts, inside, registryHeights, form.keeps), ...design.secs.slice(1)] };
    // Drawers one over another: the parts are the proportions their fronts show, so two pan drawers alike look alike.
    const shares = form.parts.filter(([kind]) => kind).map(([, share]) => share);
    design.secs = proportionFronts(design, frontStacks(studioCtx, design), stack => stack.items.map(j => shares[j]!));
  }
  const layout = presetLayoutAt(form, design);
  if (layout && form.fittings) ({ design, problems } = presetLayoutDesign(studioCtx, { name: form.name, fittings: form.fittings, ...(form.basedOn ? { basedOn: form.basedOn } : {}) }, layout, design, takes.offersFitting, takes.materials));
  return { design, problems };
}

/** A new piece of a storage preset as it opens, at `size` (the size it starts at; default its own), with every fitting
 * its layout names: what its card is drawn from. Its layout's problems are left out: a card shows the preset's intent. */
export function presetPiece(studioCtx: StudioContext, preset: PiecePreset, size: { readonly w: number; readonly h: number; readonly d?: number } = preset.size): EditorDesign {
  return buildPreset(studioCtx, preset, { ...presetDesign(preset), w: size.w, h: size.h, ...(size.d === undefined ? {} : { d: size.d }) }).design;
}
