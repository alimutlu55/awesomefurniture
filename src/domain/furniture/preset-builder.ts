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
import { piecePreset } from './piece-presets';
import { frontStacks, proportionFronts } from '../wardrobe/drawer-stacks';
import { cableHolesOf, cableSetting } from '../wardrobe/cable-hole';
import { cablePlace } from '../wardrobe/cable-hole-rules';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { laidOutEqual } from '../wardrobe/equal-doors';
import { openFloorsOf } from '../wardrobe/open-floor';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';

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

/** A layout's bays from left to right, each with its clear width and whether it is open to the floor. */
const bayRun = (node: SketchNode, x0: number, x1: number): { node: SketchNode; width: number; open: boolean }[] => isSplit(node)
  ? node.axis === 'v' ? [...bayRun(node.a, x0, node.at - SKETCH_BOARD / 2), ...bayRun(node.b, node.at + SKETCH_BOARD / 2, x1)] : [{ node, width: x1 - x0, open: false }]
  : [{ node, width: x1 - x0, open: node.floor === 'open' }];

/** The widths a piece's bays take once its knee space is kept (CabinetPresetForm.kneeSpace), from the widths they share out
 * alike: an open bay is made as wide as the knees need, the others giving the width up in proportion. Where that would
 * leave one of them narrower than it may be, they stay as shared. */
function keepKneeSpace(knee: NonNullable<CabinetPresetForm['kneeSpace']>, shared: readonly { readonly width: number; readonly open: boolean }[]): number[] {
  const kept = shared.map(b => b.open ? Math.max(b.width, knee.width) : b.width), given = kept.reduce((sum, w, i) => sum + w - shared[i]!.width, 0);
  const beside = shared.reduce((sum, b) => sum + (b.open ? 0 : b.width), 0), next = kept.map((w, i) => shared[i]!.open ? w : w * (1 - given / beside));
  return next.every((w, i) => shared[i]!.open || w >= knee.beside - 1e-9) ? next : shared.map(b => b.width);
}
/** A new piece's bay weights with its preset's knee space kept, for one made at another width than it starts at. */
export function kneeSpaceWeights(studioCtx: StudioContext, design: EditorDesign): number[] {
  const knee = piecePreset(studioCtx, design.piecePreset)?.kneeSpace, open = openFloorsOf(design);
  if (!knee || !open.size) return design.wt;
  // Shared out by the weights, not by the whole millimetres they come to: alike bays stay alike.
  const clear = sectionWidths(studioCtx, design).reduce((sum, w) => sum + w, 0), weights = design.wt.slice(0, design.n), all = weights.reduce((sum, w) => sum + w, 0);
  const widths = keepKneeSpace(knee, weights.map((w, i) => ({ width: clear * w / all, open: open.has(i) })));
  return [...widths.map(w => Math.round(w * 100)), ...design.wt.slice(design.n)];
}
/** A piece's bay weights once it is made wider or narrower: bays still as its preset sets them out are set out so at the
 * new width, its knee space kept; bays a person has moved are shared alike, as in every piece. */
export function resizedBayWeights(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): number[] {
  const preset = piecePreset(studioCtx, before.piecePreset);
  if (!preset?.kneeSpace || !preset.layout) return after.wt;
  const bays = bayRun(preset.layout, 0, sketchInterior(preset.size).W), setOut = (design: EditorDesign) => kneeSpaceWeights(studioCtx, { ...design, wt: bays.map(b => b.width) });
  const own = sectionWidths(studioCtx, before), asSet = sectionWidths(studioCtx, { ...before, wt: setOut(before) });
  return before.n === bays.length && after.n === before.n && own.every((w, i) => Math.abs(w - asSet[i]!) < .11) ? [...setOut(after), ...after.wt.slice(after.n)] : after.wt;
}

/** A platform preset's layout at the piece's width: the clear space between its uprights grown or shrunk alike, each
 * upright the same board, so a business that starts the piece wider or narrower (B53) gets the same bays in proportion,
 * its knee space kept first where it has one.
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
  const placed = place(layout, 0, 0);
  if (!form.kneeSpace) return placed;
  const { W } = sketchInterior(size), bays = bayRun(placed, 0, W), widths = keepKneeSpace(form.kneeSpace, bays);
  const joined = (i: number, x: number): SketchNode => i === bays.length - 1 ? bays[i]!.node
    : { axis: 'v', at: mm(x + widths[i]! + T / 2), a: bays[i]!.node, b: joined(i + 1, x + widths[i]! + T) };
  return joined(0, 0);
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
  // Boards thicker than a layout is drawn with take their room from beside the knee space, not a millimetre of it.
  const knee = form.basedOn ? undefined : form.kneeSpace?.width;
  if (layout && knee !== undefined && sectionWidths(studioCtx, design).some((w, i) => w < knee - .01 && openFloorsOf(design).has(i))) design = { ...design, wt: kneeSpaceWeights(studioCtx, design) };
  // Bays set out alike have end doors that cover more of the boards than the middle ones: the bays give way by that much.
  if (layout) design = laidOutEqual(studioCtx, design, wardrobePanelThickness(studioCtx, design));
  // A cable hole there is no room for at the piece's size is left out: the rest opens as it is.
  if (design.cableHoles) design = { ...design, cableHoles: cableSetting(design.n, cableHolesOf(design).filter(hole => 'place' in cablePlace(studioCtx, design, hole))) };
  return { design, problems };
}
